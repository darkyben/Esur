/** Résultat d'un appel aux objets durables : les erreurs prévues voyagent comme des données. */
export type Res<T> = { ok: T } | { error: string; status: number };
