import { describeRule, profileFields, validRule } from './profile-rules.mjs';

const fieldGroups = [...new Set(profileFields.map(field => field.section))];
const referenceModes = new Set(['eliyahu-horizon', 'eliyahu-dawn', 'eliyahu-tallit', 'eliyahu-night',
  'eliyahu-havdalah', 'eliyahu-afternoon', 'eliyahu-kippur', 'itim-rbs-g', 'itim-rbs-g-set', 'itim-rbs-candles']);
const selection = (value, text, active, enc) =>
  '<option value="' + enc(value) + '"' + (active === value ? ' selected' : '') + '>' + enc(text) + '</option>';

function amountControl(input, key, amount, enc) {
  if (!input) return '';
  const [min, max, suggested, unit] = input;
  const value = amount ?? String(suggested);
  const control = '<input name="' + key + '-amount" type="number" dir="ltr" inputmode="decimal" min="' + min + '" max="' + max +
    '" step="any" required value="' + enc(value) + '">';
  return '<label class="profile-amount"><span>' + enc(unit) + '</span>' + control + '</label>';
}

export function profileDefinition(method, enc) {
  return fieldGroups.map(section => '<details class="profile-definition"><summary>' + enc(section) + '</summary><dl>' +
    profileFields.filter(field => field.section === section &&
      (!field.dependsOn || method.settings[field.dependsOn] === 'custom-range')).map(({ key, name }) =>
      '<div><dt>' + enc(name) + '</dt><dd>' + enc(describeRule(method.settings[key], key)) +
      (Object.hasOwn(method.custom?.rules ?? {}, key) ? ' <small>· הוגדר אישית</small>' : '') + '</dd></div>').join('') +
    '</dl></details>').join('');
}

export function editProfile({ show, method, copy, methods, enc, save, back, remove }) {
  const original = copy ? undefined : method?.custom;
  const baseId = method?.custom?.base ?? method?.id ?? 'gra';
  const options = methods.map(item => selection(item.id, item.name, baseId, enc)).join('');
  show(original ? 'עריכת פרופיל' : 'פרופיל חישוב חדש',
    '<form id="profile-form" class="choice-form" novalidate><div class="dialog-scroll profile-editor">' +
    '<div class="profile-meta"><label>שם הפרופיל<input name="name" maxlength="70" required value="' + enc(original?.name ?? '') + '"></label>' +
    (original ? '<p>תבנית בסיס · ' + enc(method.subtitle.replace('בסיס · ', '')) + '</p>'
      : '<label>תבנית התחלה<select name="base">' + options + '</select></label>') + '</div>' +
    '<p class="profile-note">כל הגדרה ניתנת לשינוי בנפרד. דקות זמניות נמדדות לפי יום הנץ–שקיעה. זוויות מתייחסות למרכז השמש. זמן שתלוי בחצייה שאינה מתרחשת יוצג כחסר.</p>' +
    '<div data-profile-rules></div></div><div class="dialog-actions profile-actions">' +
    '<p class="form-error" id="profile-error" aria-live="polite"></p>' +
    (original ? '<button type="button" class="text-button" data-remove-profile>מחיקה</button>' : '') +
    '<button type="button" class="button" data-back-profile>חזרה</button>' +
    '<button type="submit" class="button primary">שמירה והוספה ללוח</button></div></form>');

  const form = document.getElementById('profile-form');
  const fieldContainer = form.querySelector('[data-profile-rules]');
  const error = form.querySelector('#profile-error');
  let settings = method?.settings ?? methods.find(item => item.id === baseId).settings;
  function renderRules() {
    fieldContainer.innerHTML = fieldGroups.map((section, index) =>
      '<details class="profile-fields"' + (index === 0 ? ' open' : '') + '><summary>' + enc(section) + '</summary><div>' +
      profileFields.filter(field => field.section === section).map(({ key, name, modes, dependsOn }) => {
        const [mode, amount] = settings[key].split(':');
        return '<div class="profile-field" data-field="' + key + '"' +
          (dependsOn ? ' data-depends-on="' + dependsOn + '"' + (settings[dependsOn] !== 'custom-range' ? ' hidden' : '') : '') +
          '><label><span>' + enc(name) + '</span>' +
          '<select name="' + key + '">' + modes.filter(item => item.id === mode || !referenceModes.has(item.id))
            .map(item => selection(item.id, item.label, mode, enc)).join('') +
          '</select></label><div data-profile-amount>' +
          amountControl(modes.find(item => item.id === mode).input, key, amount, enc) + '</div></div>';
      }).join('') + '</div></details>').join('');
  }
  renderRules();
  form.querySelector('[name=base]')?.addEventListener('change', event => {
    settings = methods.find(item => item.id === event.target.value).settings;
    renderRules();
  });
  fieldContainer.addEventListener('change', event => {
    const row = event.target.closest('[data-field]');
    if (!row || event.target.name !== row.dataset.field) return;
    const key = row.dataset.field;
    const input = profileFields.find(field => field.key === key).modes.find(mode => mode.id === event.target.value).input;
    const oldAmount = form.elements.namedItem(key + '-amount')?.value;
    const candidate = event.target.value + ':' + oldAmount;
    row.querySelector('[data-profile-amount]').innerHTML =
      amountControl(input, key, validRule(key, candidate) ? oldAmount : undefined, enc);
    for (const dependent of fieldContainer.querySelectorAll('[data-depends-on="' + key + '"]')) {
      dependent.hidden = event.target.value !== 'custom-range';
    }
  });
  form.querySelector('[data-back-profile]').addEventListener('click', back);
  form.querySelector('[data-remove-profile]')?.addEventListener('click', () => {
    if (window.confirm('למחוק את הפרופיל ״' + original.name + '״ מהלוח הזה?')) remove(original.id);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const name = data.get('name').trim();
    if (!name) {
      error.textContent = 'יש להזין שם לפרופיל.';
      form.elements.namedItem('name').focus();
      return;
    }
    const rules = {};
    for (const { key, name: fieldName, dependsOn } of profileFields) {
      const amount = data.get(key + '-amount');
      const rule = data.get(key) + (amount === null ? '' : ':' + amount);
      if (!validRule(key, rule)) {
        if (dependsOn && data.get(dependsOn) !== 'custom-range') continue;
        error.textContent = 'יש להזין ערך תקין עבור ' + fieldName + '.';
        const input = form.elements.namedItem(key + '-amount') ?? form.elements.namedItem(key);
        input.closest('details').open = true;
        input.focus();
        return;
      }
      rules[key] = rule;
    }
    const id = original?.id ?? 'custom-' + Array.from(crypto.getRandomValues(new Uint8Array(12)),
      value => value.toString(16).padStart(2, '0')).join('');
    save({ id, base: original?.base ?? data.get('base'), name, rules });
  });
  form.elements.namedItem('name').focus();
}
