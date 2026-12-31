// The generator behind every seeded town in the tests and scripts. The same
// seed always gives the same town, so a change here changes all of them.
function seeded(n) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Run something with a chosen Math.random, then put the real one back.
function withRandom(random, fn) {
  const real = Math.random;
  try {
    Math.random = random;
    return fn();
  } finally {
    Math.random = real;
  }
}
module.exports = { seeded, withRandom };
