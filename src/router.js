// Router por hash: #/ (mis binders), #/b/<id> (un binder).
const routes = [];
let root = null;
let listening = false;

export function route(pattern, view) {
  routes.push({ pattern, view });
}

export function go(path) {
  location.hash = path;
}

async function render() {
  if (!root) return;
  const path = location.hash.slice(1) || '/';
  for (const { pattern, view } of routes) {
    const m = path.match(pattern);
    if (m) {
      root.replaceChildren();
      window.scrollTo(0, 0);
      await view(root, ...m.slice(1));
      return;
    }
  }
  go('/');
}

export function start(el) {
  root = el;
  if (!listening) {
    window.addEventListener('hashchange', render);
    listening = true;
  }
  return render();
}
