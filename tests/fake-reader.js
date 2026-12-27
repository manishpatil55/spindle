// Stands in for a reader, so that the app can be tested without a player.
console.log(JSON.stringify({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', app: 'com.spotify.client', player: 'Spotify', progress_ms: 50_000, duration_ms: 200_000 }));
process.stdin.on('end', () => process.exit()).resume();
