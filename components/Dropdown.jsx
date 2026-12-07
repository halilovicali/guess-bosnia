import { useEffect, useId, useRef, useState } from 'react';

export default function Dropdown({ label, options, value, onChange, disabled }) {
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const list = useRef(null);
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  useEffect(() => {
    const button = trigger.current;
    const popup = menu.current;
    const items = list.current;
    const position = () => {
      const rect = button.getBoundingClientRect();
      const gap = 8;
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      const openAbove = below < 250 && above > below;
      const width = Math.min(rect.width, window.innerWidth - 2 * gap);
      popup.style.width = `${width}px`;
      popup.style.left = `${Math.max(gap, Math.min(rect.left, window.innerWidth - width - gap))}px`;
      items.style.maxHeight = `${Math.max(0, Math.min(320, (openAbove ? above : below) - 2 * gap) - 16)}px`;
      popup.style.top = openAbove ? 'auto' : `${rect.bottom + gap}px`;
      popup.style.bottom = openAbove ? `${window.innerHeight - rect.top + gap}px` : 'auto';
    };
    const beforeToggle = event => {
      if (event.newState === 'open') position();
    };
    const toggle = event => {
      const opening = event.newState === 'open';
      setOpen(opening);
      if (opening) items.querySelector('[aria-checked="true"]')?.focus();
    };
    const reposition = () => {
      if (popup.matches(':popover-open')) position();
    };
    popup.addEventListener('beforetoggle', beforeToggle);
    popup.addEventListener('toggle', toggle);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, { passive: true });
    return () => {
      popup.removeEventListener('beforetoggle', beforeToggle);
      popup.removeEventListener('toggle', toggle);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition);
    };
  }, []);

  function choose(option) {
    menu.current.hidePopover();
    trigger.current.focus();
    if (option !== value) onChange(option);
  }

  function onMenuKeyDown(event) {
    const items = Array.from(list.current.children);
    const index = items.indexOf(document.activeElement);
    const last = items.length - 1;
    const targets = {
      ArrowDown: index === last ? 0 : index + 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    if (Object.hasOwn(targets, event.key)) {
      event.preventDefault();
      items[targets[event.key]].focus();
    } else if (event.key === 'Tab') {
      menu.current.hidePopover();
      trigger.current.focus();
    }
  }

  return (
    <div className="dropdown">
      <span id={`${id}-label`}>{label}</span>
      <button
        type="button" className="dropdown-trigger" ref={trigger} disabled={disabled}
        aria-labelledby={`${id}-label ${id}-value`} aria-haspopup="menu" aria-expanded={open}
        popoverTarget={`${id}-menu`}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          menu.current.showPopover({ source: trigger.current });
        }}
      >
        <span id={`${id}-value`} className="dropdown-value">{selected?.label}</span>
      </button>
      <div className="dropdown-menu" id={`${id}-menu`} role="menu"
        aria-labelledby={`${id}-label`} popover="auto" ref={menu} onKeyDown={onMenuKeyDown}>
        <div className="dropdown-items" ref={list}>
          {options.map(option => (
            <button key={option.value} type="button" role="menuitemradio" tabIndex={-1}
              aria-checked={value === option.value} onClick={() => choose(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
