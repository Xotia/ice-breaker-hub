/**
 * Copie un texte, y compris en `http` où `navigator.clipboard` n'existe pas.
 * Renvoie faux si le navigateur refuse.
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Refusé par le navigateur : on tente l'ancienne méthode.
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.position = "fixed";
  field.style.opacity = "0";
  // iOS zoome sur un champ dont le texte fait moins de 16 px.
  field.style.fontSize = "16px";
  document.body.appendChild(field);
  field.select();
  field.setSelectionRange(0, text.length);
  const copied = document.execCommand("copy");
  field.remove();
  return copied;
}
