# AS 33 Me instrument materials

The Me panel viewer and the flight cockpit use the same material selection in `aircraft/as33-me/discus-finish.js`. Bind the live avionics textures first. The Winter ASI and mechanical vario have curved glass over printed dials. Their covers use a neutral highlight with lower environment intensity than the digital covers. The sustainer controller uses the navigation display lens profile. Instrument housings and mounting seats use a satin finish and retain their authored occlusion maps.

The roughness and reflection strengths are visual estimates from the D-KLME in-flight cockpit photograph. Inspect `/aircraft/as33/view.html?aircraft=as33me#panel` under Outdoor and Grazing light, then compare against the pilot view in `/?location=bjorli&aircraft=as33me&preview=cockpit`. Run `node --test tests/as33me-discus-finish.test.mjs tests/as33-triangle-budget.test.mjs` for the optics and model budgets.
