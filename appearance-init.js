// Cache the last appearance for the first paint. The service supplies the saved
// preference after authentication, including when its local port has changed.
try {
  document.documentElement.dataset.theme = localStorage.getItem('halohub.theme') === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}
