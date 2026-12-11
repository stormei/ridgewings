"""Qualify and score reserved FESSTVaL campaign cases."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys

from netCDF4 import Dataset
import numpy as np

out = Path(__file__).resolve().parent
root, stable, candidate = (Path(value).resolve() for value in sys.argv[1:4])
selection = json.loads((out / "campaign-freeze.json").read_text())
for checkpoint, expected_revision in [(stable, selection["stable"]), (candidate, selection["candidate"])]:
    actual = subprocess.check_output(["git", "-C", checkpoint, "rev-parse", "HEAD"], text=True).strip()
    if actual != expected_revision:
        raise RuntimeError(f"Unexpected runtime revision for {checkpoint}")
for filename, digest in selection["inputSha256"].items():
    if sha256((root / filename).read_bytes()).hexdigest() != digest:
        raise RuntimeError(f"Reserved input hash changed: {filename}")
for filename, digest in selection["evaluationSha256"].items():
    if sha256((out / filename).read_bytes()).hexdigest() != digest:
        raise RuntimeError(f"Frozen evaluator changed: {filename}")

LEVELS = np.arange(3, 18) * .05
G, CP, R_DRY, P_REF = 9.80665, 1004., 287.05, 100000.
SITE_LATITUDE, SITE_LONGITUDE = np.deg2rad([52.16715, 14.12275])
FALKENBERG_MSL = 73.
FIXED_HEIGHTS = np.arange(10, 3011, 25)


def numeric(var, bounds=None):
    value = np.ma.asarray(var[:], dtype=float).filled(np.nan)
    if bounds is not None:
        low, high = bounds
        value[(value < low) | (value > high)] = np.nan
    return value


def make_sonde(path):
    with Dataset(path) as d:
        altitude = numeric(d["zg"]) - float(d["zsl_start"][:])
        t = numeric(d["ta"], (200, 330))
        p = numeric(d["pa"], (55000, 110000))
        rh = numeric(d["hur"], (.005, 1.1))
        speed = numeric(d["wspeed"], (0, 90))
        direction = np.deg2rad(numeric(d["wdir"], (0, 360)))
    good = (altitude >= 5) & np.isfinite(t + p + rh + speed + direction)
    z = altitude[good]
    order = np.argsort(z, kind="stable")
    z = z[order]
    if len(z) < 2 or z[0] > 30:
        raise ValueError(f"Near-ground sonde forcing incomplete: {path.name}")
    columns = np.column_stack((t, p, rh, -speed * np.sin(direction), speed * np.cos(direction)))
    values = columns[good][order]
    return np.column_stack([np.interp(FIXED_HEIGHTS, z, item, right=np.nan) for item in values.T])


def derive_column(early, late, mid_hour):
    weight = (mid_hour - 10.75) / 6
    t, p, rh, east, south = ((1 - weight) * early + weight * late).T
    t_c = t - 273.15
    e = np.minimum(rh, 1) * 611.2 * np.exp(17.67 * t_c / (t_c + 243.5))
    q = .622 * e / (p - .378 * e)
    theta = t * (P_REF / p) ** (R_DRY / CP)
    theta_v = theta * (1 + .61 * q)
    speed_delta_squared = (east - east[0])**2 + (south - south[0])**2
    numerator = G * (theta_v - theta_v[0]) * (FIXED_HEIGHTS - FIXED_HEIGHTS[0]) / theta_v[0]
    with np.errstate(divide="ignore", invalid="ignore"):
        ri = numerator / speed_delta_squared
    # Locate the first sustained 0.25 crossing above the first four sonde
    # grid cells, omitting the 0/0 launch level and very near-surface layers.
    floor = np.searchsorted(FIXED_HEIGHTS, 100)
    k = next((i for i in range(floor, len(ri)-2) if np.all(ri[i:i+3] >= .25)), None)
    if k is None or k == floor or not np.isfinite(ri[k-1]):
        raise ValueError("No resolved convective layer top from the sonde bulk Richardson method")
    z0, z1 = FIXED_HEIGHTS[k-1:k+1]
    depth = z0 + (z1-z0) * (.25-ri[k-1]) / (ri[k]-ri[k-1])
    if not np.isfinite(depth) or depth <= 0:
        raise ValueError("Invalid mixed-layer depth")
    logarithm = np.log(e / 611.2)
    dew = 243.5 * logarithm / (17.67 - logarithm)
    below = np.isfinite(t_c + dew + east + south)
    sounding = [dict(height=int(z), temperature=tc, dewPoint=td) for z, tc, td in
                zip(FIXED_HEIGHTS[below], t_c[below], dew[below])]
    wind_layers = [dict(height=int(z), x=u, z=v) for z, u, v in
                   zip(FIXED_HEIGHTS[below], east[below], south[below])]
    profile = dict(temperature=t_c[0], dewPoint=dew[0], lapse=.0065, pressureHpa=p[0]/100,
                   inversion=float(depth), windLayers=wind_layers,
                   windReference=wind_layers[0], sounding=sounding)
    density = p[0] / (R_DRY * t[0] * (1 + .61 * q[0]))
    return profile, float(np.mean(theta_v[FIXED_HEIGHTS <= depth])), density, t[0], p[0], q[0]


def solar_vector(stamp, hour):
    day = datetime.strptime(stamp, "%Y%m%d").timetuple().tm_yday
    annual = 2*np.pi/365 * (day-1+(hour-12)/24)
    declination = (.006918-.399912*np.cos(annual)+.070257*np.sin(annual)
                   -.006758*np.cos(2*annual)+.000907*np.sin(2*annual)
                   -.002697*np.cos(3*annual)+.00148*np.sin(3*annual))
    correction = 229.18*(.000075+.001868*np.cos(annual)-.032077*np.sin(annual)
                         -.014615*np.cos(2*annual)-.040849*np.sin(2*annual))
    angle = np.deg2rad(15*(hour-12)+np.rad2deg(SITE_LONGITUDE)+correction/4)
    east = -np.cos(declination)*np.sin(angle)
    up = np.sin(SITE_LATITUDE)*np.sin(declination)+np.cos(SITE_LATITUDE)*np.cos(declination)*np.cos(angle)
    south = np.sin(SITE_LATITUDE)*np.cos(declination)*np.cos(angle)-np.cos(SITE_LATITUDE)*np.sin(declination)
    return dict(x=east,y=up,z=south)


def window_coordinates(ds, stamp):
    # The L2 product labels half-hour statistics at the right edge.
    origin = re.search(r"T(\d\d):(\d\d):(\d\d)", ds["time"].units)
    h, m, s = map(int, origin.groups())
    actual_hours = h + m/60 + s/3600 + numeric(ds["time"])/3600
    return np.rint(2*actual_hours)/2


def prepare(stamp, cloudy):
    forcing = root / "forcing"
    sondes = [make_sonde(forcing / f"sups_rao_sonde00_l1_any_v00_{stamp}{launch}.nc")
              for launch in ("104500", "164500")]
    day_start = datetime.strptime(stamp, "%Y%m%d").replace(tzinfo=timezone.utc).timestamp()
    rows, excluded = [], []
    with Dataset(forcing / f"sups_rao_turb00_l2_any_v00_{stamp}.nc") as flux, Dataset(
        root / f"{stamp}_lindenberg_classification.nc") as cloud:
        t_flux = (numeric(flux["time"]) - day_start) / 3600
        t_cloud = numeric(cloud["time"])
        h_flags = np.ma.filled(flux["hfss_flag"][:], 0)
        le_flags = np.ma.filled(flux["hfls_flag"][:], 0)
        rain = numeric(cloud["rain_detected"])
        for end in np.arange(11.5, 15.1, .5):
            f = (t_flux > end-.5) & (t_flux <= end)
            c = (t_cloud >= end-.5) & (t_cloud < end)
            if f.sum() != 1 or np.any(h_flags[f] != 3) or np.any(le_flags[f] != 3):
                excluded.append(dict(endHour=end, reason="Incomplete good-quality surface forcing"))
                continue
            if not c.any() or not np.isfinite(rain[c]).all() or np.any(rain[c] != 0):
                excluded.append(dict(endHour=end, reason="Rain or missing regional rain flag"))
                continue
            try:
                profile, theta_v, density, temp, pressure, q = derive_column(*sondes, end-.25)
            except ValueError as e:
                excluded.append(dict(endHour=end, reason=str(e)))
                continue
            h = float(np.mean(numeric(flux["hfss"])[f]))
            le = float(np.mean(numeric(flux["hfls"])[f]))
            latent_heat = 2501000.-2369.*(temp-273.15)
            vflux = (P_REF/pressure)**(R_DRY/CP)*((1+.61*q)*h/(density*CP)+.61*temp*le/(density*latent_heat))
            if not np.isfinite(vflux) or vflux <= 0:
                excluded.append(dict(endHour=end, reason="Missing or nonpositive buoyancy forcing"))
                continue
            profile["excess"] = 5.5 if cloudy else 5.8
            rows.append(dict(endHour=end, profile=profile, thetaV=theta_v, flux=vflux,
                             velocityScale=(G*profile["inversion"]*vflux/theta_v)**(1/3),
                             sensibleWm2=h, latentWm2=le, sun=solar_vector(stamp,end-.25)))
    return dict(date=stamp, cloudy=cloudy, windows=rows, excluded=excluded)


def targets(day):
    stamp = day["date"]
    with Dataset(root / f"fval_fmi_dlidST00_l2_any_v00_{stamp}.nc") as lidar, Dataset(
        root / f"{stamp}_lindenberg_classification.nc") as cloud:
        z = numeric(lidar["height"])
        t = window_coordinates(lidar, stamp)
        t_cloud = numeric(cloud["time"])
        variance = numeric(lidar["w2"], (0, 1e4))
        cloud_base = numeric(cloud["cloud_base_height_amsl"], (FALKENBERG_MSL, 1e4))
        cloud_height = numeric(cloud["height"])
        classes = np.ma.filled(cloud["target_classification"][:], -1)
        status = np.ma.filled(cloud["detection_status"][:], -1)
        selected, audit = [], []
        for row in day["windows"]:
            end = row["endHour"]
            k = np.flatnonzero(t == end)
            if len(k) != 1:
                continue
            heights = LEVELS * row["profile"]["inversion"]
            plume = np.interp(heights, z, variance[k[0]], left=np.nan, right=np.nan) / row["velocityScale"]**2
            c = (t_cloud >= end-.5) & (t_cloud < end)
            low = (cloud_base - FALKENBERG_MSL) <= row["profile"]["inversion"]
            times = np.flatnonzero(c & low & np.isfinite(cloud_base))
            cb = []
            for index in times:
                nearest = int(np.abs(cloud_height - cloud_base[index]).argmin())
                if classes[index, nearest] == 1 and status[index, nearest] in (1, 3):
                    cb.append(float(cloud_base[index] - FALKENBERG_MSL))
            if day["cloudy"] and cb:
                plume[heights >= np.median(cb)] = np.nan
            valid_levels = int(np.isfinite(plume).sum())
            audit.append(dict(endHour=end, validLevels=valid_levels, liquidCloudReports=len(cb)))
            if valid_levels >= 10 and (len(cb) >= 2 if day["cloudy"] else not cb):
                selected.append((end, plume, cb))
        return selected, audit


def evaluate(day, actual, base, test):
    if len(actual) < 4:
        return dict(date=day["date"], decision="inconclusive", pairedWindows=len(actual),
                    reason="Fewer than four valid, forced 30-minute windows", excluded=day["excluded"])
    times, profiles, clouds = zip(*actual)
    observed = np.array(profiles)
    valid = np.isfinite(observed).all(axis=0)
    levels = LEVELS[valid]
    if len(levels) < 10:
        return dict(date=day["date"], decision="inconclusive", pairedWindows=len(actual),
                    commonLevels=len(levels), reason="Fewer than ten common height levels", excluded=day["excluded"])
    obs = observed[:, valid]
    means = np.mean(obs, axis=0)
    tolerance = float(np.sqrt(np.mean(np.var(obs, axis=0, ddof=1))))
    report = dict(date=day["date"], pairedWindows=len(times), commonLevels=len(levels),
                  endHours=times, levels=levels.tolist(), observedProfile=means.tolist(),
                  observedProfileSpreadRms=tolerance, excluded=day["excluded"])
    for label, simulated in (("baseline",base), ("candidate",test)):
        by_time = {window["endHour"]: window for window in simulated["windows"]}
        predicted = np.array([by_time[time]["variance"] for time in times])[:,valid].mean(axis=0)
        error = float(np.sqrt(np.mean((predicted-means)**2)))
        report[label] = dict(profile=predicted.tolist(), error=error)
        if day["cloudy"]:
            obs_clouds = np.concatenate(clouds)
            sim_clouds = [v for time in times for v in by_time[time]["clouds"]]
            if len(obs_clouds) and sim_clouds:
                error_m = abs(float(np.median(sim_clouds)-np.median(obs_clouds)))
                iqr = float(np.diff(np.quantile(obs_clouds,[.25,.75]))[0])
                report[label]["cloudBase"] = dict(observedM=float(np.median(obs_clouds)),
                  simulatedM=float(np.median(sim_clouds)),errorM=error_m,spreadM=iqr,passGate=error_m<=iqr,
                  observedCount=len(obs_clouds),simulatedCount=len(sim_clouds))
    profile_pass = report["candidate"]["error"] < report["baseline"]["error"] and report["candidate"]["error"] <= tolerance
    report["decision"] = "pass" if profile_pass else "fail"
    if day["cloudy"]:
        if not report["candidate"].get("cloudBase"):
            report["cloudDecision"] = "inconclusive"
        else:
            report["cloudDecision"] = "pass" if report["candidate"]["cloudBase"]["passGate"] else "fail"
            if report["cloudDecision"] == "fail":
                report["decision"] = "fail"
    return report


def qualify(stamp, cloudy):
    day = prepare(stamp, cloudy)
    row = dict(date=stamp, cloudy=cloudy, usableForcingWindows=len(day["windows"]),
               excluded=day["excluded"], decision="inconclusive", lidarOpened=False)
    if len(day["windows"]) < 4:
        row["reason"] = "Fewer than four good forced half-hours"
        return row, day, []
    actual, audit = targets(day)
    row.update(lidarOpened=True, pairedWindows=len(actual), coverage=audit)
    if len(actual) < 4:
        row["reason"] = "Fewer than four eligible colocated-in-time cloud and lidar windows"
    else:
        common = int(np.isfinite(np.stack([value[1] for value in actual])).all(axis=0).sum())
        row["commonLevels"] = common
        if common < 10:
            row["reason"] = "Fewer than ten common lidar heights"
        else:
            row["decision"] = "qualified"
    return row, day, actual


coverage_only = sys.argv[4:] == ["--coverage-only"]
report = {"candidate": selection["candidate"], "coverage": [], "scores": []}
for regime in ("cloudTopped", "clear"):
    if any(score["decision"] == "fail" for score in report["scores"]):
        break
    for stamp in selection["screenOrder"][regime]:
        coverage, day, actual = qualify(stamp, regime == "cloudTopped")
        report["coverage"].append(coverage)
        if coverage["decision"] != "qualified":
            continue
        if coverage_only:
            break
        manifest = root / f"sealed-{stamp}-model-input.json"
        used = {window[0] for window in actual}
        replay = {**day, "windows": [row for row in day["windows"] if row["endHour"] in used]}
        manifest.write_text(json.dumps(dict(days=[replay], levels=LEVELS.tolist()), allow_nan=False))

        def replay_checkout(checkout):
            data = subprocess.check_output(["node", out / "field-model.mjs", checkout, manifest], text=True)
            return json.loads(data)[0]

        with ThreadPoolExecutor(max_workers=2) as pool:
            stable_data, candidate_data = pool.map(replay_checkout, (stable, candidate))
        result = evaluate(day, actual, stable_data, candidate_data)
        result["regime"] = regime
        report["scores"].append(result)
        (out / "campaign-progress.json").write_text(json.dumps(report, indent=2) + "\n")
        break
print(json.dumps(report, indent=2, allow_nan=False))


