/**
 * The plain purple picture an iPhone shows before the app has loaded. The moving
 * splash starts on the same colour. An iPhone only takes a picture that is
 * exactly its own size: width, height and sharpness.
 */
const IPHONES = [
  [375, 667, 2],
  [414, 896, 2],
  [414, 736, 3],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 896, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
];

export const STARTUP_IMAGES = IPHONES.map(([width, height, sharpness]) => ({
  url: `/splash/start-${width * sharpness}x${height * sharpness}.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${sharpness}) and (orientation: portrait)`,
}));

/** Kept for as long as the app is open: the drawing was shown already */
export const SPLASH_SEEN_KEY = "spendli_splash_seen";
