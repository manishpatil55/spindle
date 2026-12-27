// The app's news, for every page that shows it: follow((kind, value) => ...);
// kind is 'now', 'desk', 'sound', 'bye', or 'none' when this is not the app.
export function follow(tell) {
  let known = false;
  (function open() {
    const socket = new WebSocket(`${location.origin.replace('http', 'ws')}/api/listen`);
    socket.onmessage = ({ data }) => { known = true; tell(...JSON.parse(data)); };
    socket.onclose = () => (known ? setTimeout(open, 2000) : tell('none')); // the app comes back after an update
  })();
}
