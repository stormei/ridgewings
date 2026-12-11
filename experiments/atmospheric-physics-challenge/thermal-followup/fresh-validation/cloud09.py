"""Score a supplementary cloud-only case after checking the freeze."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

from netCDF4 import Dataset
import numpy as np

out = Path(__file__).resolve().parent
root, stable, candidate = (Path(value).resolve() for value in sys.argv[1:4])
selection = json.loads((out / "cloud09-freeze.json").read_text())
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


def qualified_bases(day):
    selected, coverage = {}, []
    with Dataset(root / f'{day["date"]}_lindenberg_classification.nc') as cloud:
        time = numeric(cloud["time"])
        heights = numeric(cloud["height"])
        base = numeric(cloud["cloud_base_height_amsl"], (FALKENBERG_MSL, 10000))
        classification = np.ma.filled(cloud["target_classification"][:], -1)
        detection = np.ma.filled(cloud["detection_status"][:], -1)
        for window in day["windows"]:
            end = window["endHour"]
            ceiling = FALKENBERG_MSL + window["profile"]["inversion"]
            masked = (time >= end - .5) & (time < end) & np.isfinite(base) & (base <= ceiling)
            observed = []
            for index in np.flatnonzero(masked):
                bin_id = int(np.argmin(np.abs(heights - base[index])))
                if classification[index, bin_id] == 1 and detection[index, bin_id] in (1, 3):
                    observed.append(float(base[index] - FALKENBERG_MSL))
            coverage.append({"endHourUtc": end, "liquidCloudReports": len(observed)})
            if len(observed) >= 2:
                selected[end] = observed
    return selected, coverage


day = prepare("20210609", True)
selected, coverage = qualified_bases(day)
result = {"date": day["date"], "candidate": selection["candidate"], "pairedWindows": len(selected),
          "coverage": coverage, "excluded": day["excluded"], "cloudDecision": "inconclusive",
          "fullWetValidation": "inconclusive: matching FMI L2 wind-variance archive has no June 9 file"}
if len(selected) >= 4:
    if sys.argv[4:] == ["--coverage-only"]:
        result["cloudDecision"] = "qualified"
    else:
        replay = {**day, "windows": [row for row in day["windows"] if row["endHour"] in selected]}
        manifest = root / "sealed-cloud-only-model-input.json"
        manifest.write_text(json.dumps(dict(days=[replay], levels=[]), allow_nan=False))
        observed = np.concatenate(list(selected.values()))
        median = float(np.median(observed))
        spread = float(np.diff(np.quantile(observed, [.25, .75]))[0])

        def modeled_base(checkout):
            output = subprocess.check_output(["node", out / "field-model.mjs", checkout, manifest], text=True)
            values = [height for row in json.loads(output)[0]["windows"] for height in row["clouds"]]
            if not values:
                return {"count": 0, "decision": "inconclusive"}
            model_median = float(np.median(values))
            error = model_median - median
            return {"count": len(values), "medianM": model_median, "biasM": error,
                    "decision": "pass" if abs(error) <= spread else "fail"}

        with ThreadPoolExecutor(max_workers=2) as pool:
            stable_result, candidate_result = pool.map(modeled_base, (stable, candidate))
        result.update(observedM=median, observedIqrM=spread, observedCount=len(observed),
                      stable=stable_result, optimized=candidate_result,
                      cloudDecision=candidate_result["decision"])
print(json.dumps(result, indent=2, allow_nan=False))

