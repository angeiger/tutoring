/**
 * Progressive enhancement for the enquiry and withdrawal forms.
 * Without this script the forms still work: the server validates everything.
 *
 * What it adds:
 *  - `t`: milliseconds between page load and submit (the server rejects < 3 s; a missing `t` means no JavaScript)
 *  - `src`: marketing tag from ?src= (only [a-z0-9-], max 40), copied into the hidden field
 *  - the postcode field only while "Hausbesuch" is selected
 *  - inline error texts (aria-describedby, aria-invalid, focus on the first problem)
 *  - one click on the submit button is enough (no double submission)
 *  - "back" links on the error page go back in history, so the entries stay in the form
 */

const SRC = /^[a-z0-9-]{1,40}$/;

function feldFehler(feld: HTMLElement): HTMLElement | null {
  return document.getElementById(`${feld.id}-fehler`);
}

function zeigeFehler(feld: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, art: 'leer' | 'ungueltig'): void {
  const box = feldFehler(feld);
  if (!box) return;
  box.textContent = box.dataset[art] ?? box.dataset.leer ?? box.dataset.ungueltig ?? '';
  box.hidden = false;
  feld.setAttribute('aria-invalid', 'true');
  const ids = (feld.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  if (!ids.includes(box.id)) feld.setAttribute('aria-describedby', [...ids, box.id].join(' '));
}

function loescheFehler(feld: HTMLElement): void {
  const box = feldFehler(feld);
  if (!box || box.hidden) return;
  box.hidden = true;
  box.textContent = '';
  feld.removeAttribute('aria-invalid');
  const ids = (feld.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== box.id);
  if (ids.length > 0) feld.setAttribute('aria-describedby', ids.join(' '));
  else feld.removeAttribute('aria-describedby');
}

/** Returns the invalid fields in document order. Hidden or disabled fields are skipped. */
function pruefe(form: HTMLFormElement): (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[] {
  const schlecht: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[] = [];
  const felder = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea');
  for (const feld of felder) {
    if (feld.disabled || feld.type === 'hidden' || !feldFehler(feld)) continue;
    const wert = feld.value.trim();
    if (feld.required && wert === '') {
      zeigeFehler(feld, 'leer');
      schlecht.push(feld);
    } else if (feld instanceof HTMLInputElement && feld.type === 'email' && wert !== '' && feld.validity.typeMismatch) {
      zeigeFehler(feld, 'ungueltig');
      schlecht.push(feld);
    } else if (feld instanceof HTMLInputElement && feld.name === 'plz' && wert !== '' && !/^\d{5}$/.test(wert)) {
      zeigeFehler(feld, 'ungueltig');
      schlecht.push(feld);
    } else {
      loescheFehler(feld);
    }
  }
  return schlecht;
}

function starte(form: HTMLFormElement): void {
  // We show our own messages; without this script the browser's own checks run.
  form.noValidate = true;

  const taste = form.querySelector<HTMLButtonElement>('[data-senden]');
  const status = form.querySelector<HTMLElement>('[data-status]');
  const zeit = form.querySelector<HTMLInputElement>('input[name="t"]');
  const srcFeld = form.querySelector<HTMLInputElement>('input[name="src"]');

  if (srcFeld) {
    const roh = (new URLSearchParams(location.search).get('src') ?? '').toLowerCase();
    if (SRC.test(roh)) srcFeld.value = roh;
  }

  // Postcode only for house visits. Disabled fields are not sent, so no stale value travels along.
  const ort = form.querySelector<HTMLSelectElement>('select[name="ort"]');
  const plzBox = form.querySelector<HTMLElement>('[data-plz]');
  const plz = plzBox?.querySelector<HTMLInputElement>('input');
  if (ort && plzBox && plz) {
    const umschalten = (): void => {
      const an = ort.value === 'hausbesuch';
      plzBox.hidden = !an;
      plz.disabled = !an;
      if (!an) loescheFehler(plz);
    };
    ort.addEventListener('change', umschalten);
    umschalten();
  }

  form.addEventListener('input', (e) => {
    if (e.target instanceof HTMLElement) loescheFehler(e.target);
  });
  form.addEventListener('change', (e) => {
    if (e.target instanceof HTMLElement) loescheFehler(e.target);
  });

  form.addEventListener('submit', (e) => {
    const schlecht = pruefe(form);
    if (schlecht.length > 0) {
      e.preventDefault();
      if (status) status.textContent = schlecht.length === 1 ? 'Bitte prüfe ein Feld.' : `Bitte prüfe ${schlecht.length} Felder.`;
      schlecht[0].focus();
      return;
    }
    if (zeit) zeit.value = String(Math.round(performance.now()));
    if (taste) taste.disabled = true;
  });

  // Coming back with the browser's back button (bfcache): the button must work again.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && taste) taste.disabled = false;
  });
}

document.querySelectorAll<HTMLFormElement>('form[data-formular]').forEach(starte);

for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-zurueck]')) {
  link.addEventListener('click', (e) => {
    if (history.length > 1 && document.referrer.startsWith(location.origin)) {
      e.preventDefault();
      history.back();
    }
  });
}

export {};
