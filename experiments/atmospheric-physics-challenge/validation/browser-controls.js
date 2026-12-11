const benchmarkDiagnostics = new URLSearchParams(location.search).get('benchdiag');
if (benchmarkDiagnostics === 'on' || benchmarkDiagnostics === 'off') {
  localStorage.setItem('flightline-weather-v10', JSON.stringify({
    'condition-date':'2026-06-21','time-of-day':'14',
    'atmosphere-model':'fair','terrain-flow-setting':'on',
    'lift-guide-setting':benchmarkDiagnostics==='on'?'flow':'off'
  }));
}
