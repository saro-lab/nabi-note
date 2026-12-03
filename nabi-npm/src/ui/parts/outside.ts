export function closeOnOutside(
  owner: Document,
  inside: () => readonly (Element | null)[],
  close: () => void,
): () => void {
  const onDown = (event: Event): void => {
    const target = event.target;
    if (target !== null && typeof (target as Node).nodeType === 'number') {
      for (const el of inside()) {
        if (el && el.contains(target as Node)) return;
      }
    }
    close();
  };
  owner.addEventListener('pointerdown', onDown, true);
  return () => owner.removeEventListener('pointerdown', onDown, true);
}
