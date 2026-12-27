// The build puts a hash of the code in the file's name (/assets/index-C1xzShf8.js), so new code always
// has a new name. index.html names the current file. If it does not name the one that runs here, a
// newer version was deployed. No version number has to be kept anywhere.
export async function isNewVersionLive(): Promise<boolean> {
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  if (!running) return false;

  // Asks the server and not the browser's cache, which may hold the old page.
  const res = await fetch("/", { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  const html = await res.text();
  // Something else answered, such as the login page of a public Wi-Fi.
  if (!html.includes('id="root"')) throw new Error("Not the app's page");
  return !html.includes(new URL(running.src).pathname);
}
