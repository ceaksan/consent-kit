import css from 'vanilla-cookieconsent/dist/cookieconsent.css?inline';

if (typeof document !== 'undefined' && !document.getElementById('cc-vendor-css')) {
  const style = document.createElement('style');
  style.id = 'cc-vendor-css';
  style.textContent = css;
  document.head.prepend(style);
}
