# Molde shoreline imagery blend — experimental

Gameplay only, enabled for Molde. The existing water body colour mixes with
the loaded terrain imagery over a nominal 45-metre shoreline blend (previously 12 metres).
Ripples, water alpha and terrain cutouts are unchanged. Near-shore clarity now
blends the sampled image after the water reflection/body composite, reducing
reflection dominance when looking down but retaining it at grazing angles.
The image receives a weather-diffuse adjustment (not physical refraction).
This avoids revealing clipped terrain or introducing
coplanar transparent geometry.

The implementation reuses one active high-resolution coastline tile and the
finest visible imagery mosaic. It fades out at coverage boundaries and when
the strip becomes subpixel. Two filtered coastline mip levels estimate proximity,
giving a soft outer tail rather than four binary offset samples. The width is
approximate, varying with coastline shape and mask mip footprint;
this is not bathymetry. Green/very dark imagery is suppressed, but there is no
reliable quay/rock/beach classifier. Quay coastline geometry remains sharp.

Width and strength are configured in game.js (45 m, 0.985). Near-shore imagery
reaches full strength sooner within the existing fade; a fifth-power viewing
angle response keeps it clearer at oblique angles while preserving most
reflection at the horizon. The clearer shallow
image retains 92–98% of sampled linear colour before the weather adjustment.
Offshore output remains unchanged where the shallow mask is zero.
Append `&shoreblend=0`
to the gameplay URL for an unblended comparison. No extra draw calls or scene
captures are added, but extra fragment texture samples have a nonzero GPU cost.
The experiment is intentionally limited to the current high-resolution mask
tile, not the entire fjord or showcase.
