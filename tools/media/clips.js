// The clip list for docs/media/clips. Copy to tools/media/clips.js. Same shape
// as shots.js, plus:
//   secs     length in seconds, at most 10
//   act(M, A)  starts when recording starts and runs while shoot.mjs steps the
//            game two simulation frames per video frame (30 fps)
//   each(M, A) optional, runs before every simulation frame (a slow pan)
//   poster   where the poster frame sits, 0..1 (default 0.5)
//   crf      x264 quality (default 28; raise it for rain or noise)
// shots.js is loaded first in the same scope, so its helpers (MS) are here.
// Anything on the wall clock (setTimeout, setInterval, Date.now,
// performance.now) runs fast while frames are stepped: drive it from act()
// in frames, or say so in the caption.

const MEDIA_CLIPS = [];
