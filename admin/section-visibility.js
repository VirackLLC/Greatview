const sections = [
  { id: 'services', label: 'Services', heading: 'services-title', hasContent: value => value.services?.length > 0 },
  { id: 'gallery', label: 'Project Gallery', heading: 'gallery-title', hasContent: value => value.gallery?.length > 0 },
  { id: 'spotlight', label: 'Project Spotlight', heading: 'featured-title', hasContent: value => Boolean(value.featured) }
];

export function publicationVisibilityWarnings(content) {
  const warnings = [];
  for (const [name, value] of [['Residential', content], ['Commercial', content.commercial]]) {
    if (!value) continue;
    if (name === 'Commercial' && !value.enabled) {
      if (value.hero || sections.some(section => section.hasContent(value))) warnings.push('Commercial is switched off. Its photos will not appear on the public website.');
      continue;
    }
    for (const section of sections) {
      if (section.hasContent(value) && value.website.sections.find(item => item.id === section.id)?.visible === false) {
        warnings.push(`${name} ${section.label} is hidden. Its saved content will not appear on the public website.`);
      }
    }
  }
  return warnings;
}

// Keep controls mounted while typing, uploading or moving photos so focus is retained.
export function updateSectionVisibility(value, mode, onChange) {
  for (const section of sections) {
    const container = document.querySelector(`[aria-labelledby="${section.heading}"]`);
    if (!container) continue;
    let controls = container.querySelector('[data-photo-visibility]');
    if (!controls) {
      controls = document.createElement('div');
      controls.dataset.photoVisibility = section.id;
      controls.className = 'field-group';
      const label = document.createElement('label');
      label.className = 'section-toggle';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.setAttribute('aria-label', `Display ${section.label} on website`);
      label.append(checkbox, document.createTextNode(`Show ${section.label} on website`));
      const hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.id = `photo-visibility-${section.id}`;
      checkbox.setAttribute('aria-describedby', hint.id);
      controls.append(label, hint);
      container.querySelector('.section-heading').after(controls);
    }
    const checkbox = controls.querySelector('input');
    const setting = value.website.sections.find(item => item.id === section.id);
    checkbox.checked = setting?.visible !== false;
    checkbox.onchange = () => {
      if (setting) setting.visible = checkbox.checked;
      onChange();
    };
    controls.querySelector('p').textContent = !checkbox.checked
      ? 'Hidden on the website. Uploading photos or publishing does not turn this section on. Turn it on here, then publish.'
      : !section.hasContent(value)
        ? 'Add photos or services before this section can appear. Then publish your changes.'
        : mode === 'commercial' && !value.enabled
          ? 'This section is selected, but Commercial is switched off. Enable Commercial above and publish when ready.'
          : 'Selected to appear on the website after publishing.';
  }
}
