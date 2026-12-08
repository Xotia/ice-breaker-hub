/** Liste des lieux possibles (pour la devinette bonus de l'imposteur). */
export async function getLocations(): Promise<string[]> {
  const res = await fetch('/api/spyfall/locations');
  if (!res.ok) {
    throw new Error('Impossible de charger la liste des lieux.');
  }
  return res.json();
}
