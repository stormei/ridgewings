// Deardorff (1970): surface virtual potential temperature flux in K m/s,
// depth in m AGL and mixed-layer virtual potential temperature in K.
export function convectiveVelocity(depth, flux, virtualTemperature) {
 return depth>0&&flux>0&&virtualTemperature>0
  ?Math.cbrt(9.80665*depth*flux/virtualTemperature):0;
}

// Lenschow et al. (1980) ensemble variance relative to w* squared.
export function convectiveVariance(fraction) {
 if(fraction<=0||fraction>1)return 0;
 return 1.8*fraction**(2/3)*(1-.8*fraction)**2;
}

const variancePeak=1/(4*.8);
const sigmaPeak=Math.sqrt(convectiveVariance(variancePeak));

export function plumeFieldFactor(fraction, referenceRadius, actualRadius) {
 // For separated, self-similar cores distributed at fixed density,
 // horizontal variance is proportional to core area times amplitude squared.
 return Math.sqrt(convectiveVariance(fraction))/sigmaPeak*referenceRadius/actualRadius;
}
