export type WebHostId = 'vercel' | 'runner' | 'render';

export interface WebHostProvider {
  id: WebHostId;
  title: string;
}
