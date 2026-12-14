# Flightline AS 33 Me · D-KLME v1.0

[Start a flight at Bjorli](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) or [inspect the live panel](http://127.0.0.1:4173/aircraft/as33-me/view.html#dashboard) with the Vite server running. The game, planner and showcase use `AS33-Me-electric-v1.glb` under the existing `as33me` aircraft ID.

## Using the cockpit

Press **C** to enter the cockpit. Use **Cockpit views** at bottom left to lean in to the CU-34, side consoles, window, pedals, harness or another instrument. **Home** returns to the pilot view. Flight continues while looking at controls. Hover for a label. Click buttons and switches. Turn a dial with the wheel. Shift reverses a step. Drag empty space to look around.

| Group | In the simulator |
| --- | --- |
| Flight controls | Drag the grip for pitch and roll. Hold or drag either rudder pedal. Releasing the pointer centres the input. Keyboard and gamepad take precedence. |
| Left console | Click or scroll the flap handle through eight detents. Drag the blue airbrake or click for full travel. Scroll the trim control or green trim paddle. The yellow toggle uses Flightline's tow command. |
| Right console | Click the gear lever. Scroll the backrest and seat adjustment to move the pilot eye. Drag the air outlet to aim it. Click or scroll for flow. The harness buckle moves its release bar. |
| Water ballast | Click or scroll the schematic when stationary on the ground to add or remove a quarter load. The three switches control the outer pair, inner pair and tail. The tail also drains with the inner pair. The simulation starts dry. |
| Canopy | White paddles open and close the canopy. Click, drag or scroll the side pane. Each red handle arms a separate simulated release. Both together remove the canopy and attached panel until restart. |
| Instruments | The two mechanical hands and compass follow live flight data. Click the V8 face for netto, the centre key for another page, and the outer keys to change MacCready. |
| LX9070 | The map opens the larger flight panel. The four encoders and eight keys operate the same device. Hold key 4 for four seconds to switch off. Press it to restart. Stick buttons send page, mode and softkey commands. |
| ACD-57 | Select volume, channel, transponder or barometric setting with the top keys. Turn the concentric knobs. Click the display to exchange frequencies. In XPDR mode the inner click advances a digit. Hold PTT on the stick for TX. |
| Electrical | The two selectors connect the flight and COM buses to main, reserve or off. The centre buttons switch each source. The breakers isolate the radio and motor controls. The panel toggles run timed wing cleaning and the anti-collision lamp. |
| CU-34 | Use the red starter on the lower module to deploy or stow. Drag the lever or turn the encoder for power. Click the screen or encoder for the second page. The red stop above the compass isolates the drive and clears commanded power. A second click resets it. The small mirror looks aft at the motor. |

The inspection page uses a test flight at Bjorli with adjustable readings. Its **Test inputs** drawer also controls the exterior animations. Press **H** to hide or show the tools.

## Simulation boundaries

These are Flightline behaviours for a visual simulation. Equipment logic and switch assignments are approximations. The COM, transponder, PTT and receiver volume are local instrument states without a radio network, live microphone or ATC service. The standby supply, harness, wing cleaning, vent, rear-view mirror and canopy release are simplified. The mirror renders the aircraft against the flight reflection cube, with a fixed sky colour in the inspection viewer. The release hides the assembly and disconnects the instruments. There is no detached canopy trajectory. The 40 + 40 + 3 L ballast groups, station positions and drain rates are gameplay estimates. The physical water load affects five JSBSim point masses. LX performance settings are pilot inputs. The electric drive uses Flightline's existing thrust, mast drag, RPM and charge model.

## Asset provenance and checks

The packed simulator authoring scene is `aircraft/as33-me/AS33-Me-electric.blend`. The read-only approved master remains separate. Its GLB SHA-256 is `0b311b4945b8dadbd03fadd700b21cf4a7baf626680050b725ae0a97e9d417d6`. The flight copy preserves the 343,528 triangles. It contains 24 animation clips and dial textures without baked needle shadows. The exposure disc and live yaw string fit within the 350,000 triangle budget.

To reproduce the variant, copy the two files in `aircraft/as33-me/faces/` to a clean output directory under `faces/`. Run Blender 5.2 on the frozen .blend with `--background --python-exit-code 1 --python scripts/as33me-v1-export.py -- <frozen.glb> <legacy.glb> <output-directory>`. The earlier `AS33-Me-electric.glb` supplies exterior motion only and still supports the legacy reference tools. The game skips the legacy interior patches.

Run `node --test tests/as33me-v1.test.mjs` for mesh loading, animation ownership, control bindings, electrical isolation, radio, airspeed, flap detents, mass and budget checks. Run `npm run build` and compare the versioned GLB's SHA-256 with the corresponding built asset. In the browser check free flight, the planner, the CU-34 and the cockpit view selector.

## Cockpit lighting and instrument glass

The game and inspection viewer load a separate lighting bake for the v1.0 flight mesh. In the 1280 × 1024 RG texture, red measures nearby contact within 42 mm and green estimates incoming light through the canopy. The bake traces 48 directions per panel sample. It covers ten independent surfaces including dials, displays and fascias. Other cabin parts use vertex attributes for daylight. The original UVs, material textures and flight GLB stay intact. Browsers without gzip stream support retain the original material AO.

Moving hands are excluded from the bake. In addition to directional shadows they occlude indirect light on the dial using their current orientation. The cockpit skylight uses the existing 2048-pixel shadow map with a 1.16 m field. LCDs keep their independent backlights. The seven cover materials distinguish curved dial glass from flat coated windows. They reuse the cockpit cubemap, filtering the aft view with a backrest-plane approximation. The canopy keeps depth-corrected reflections and a separate transmission pass. These are approximations for Flightline's renderer, guided by the MSFS 2024 SDK sections on [ambient occlusion](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/ambient-occlusion/) and [translucent elements](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/translucent-elements/).

Rebake if the flight GLB changes, including vertex reordering. Run from the simulator root with Blender 5.2 on the path.

```sh
blender --background --factory-startup --python-exit-code 1 -P scripts/as33me-v1-visibility.py -- aircraft/as33-me/AS33-Me-electric-v1.glb aircraft/as33-me/master-visibility.bin
node --test tests/as33me-v1*.test.mjs tests/discus2c-interior-reflection.test.mjs
```

Check the airspeed and mechanical variometer with **Test inputs** in the [cockpit viewer](../aircraft/as33-me/view.html#airspeed). Vary speed and climb independently. In free flight, inspect the LX9070 and ACD-57 from the dashboard and at an oblique angle. Confirm that reflections move with the viewpoint and that the needles and digits remain readable.
