// What's still loading when a player screen opens, for the loading bar
// (ui/LoadingScreen.jsx). The body tracking reports here (PresenceTile.jsx);
// the hand tracker has its own status (hands/handTracker.js) and the house
// model goes through drei's loading manager.
//
//   body: idle → starting (asking for the camera) → loading (ml5 MoveNet) →
//         tracking, or blocked (no camera: nothing more to wait for)

export const loading = { body: 'idle' }
