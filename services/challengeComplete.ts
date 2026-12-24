export interface CompletedChallenge {
  user_id: number;
  challenge_id: number;
}

/** `moves` sono tutte le mosse in notazione UCI, risposte comprese: il database le controlla. */
export const setChallengeComplete = async (challengeID: number, moves: string[]) => {
  const { getApiHeaders } = await import('../lib/api');
  const response = await fetch('/api/challengeComplete', {
    method: 'POST',
    headers: await getApiHeaders(),
    body: JSON.stringify({ challengeID, moves }),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status} - ${response.statusText}`);
  }

  return response.json();
};

export const getChallengeComplete = async (): Promise<CompletedChallenge[]> => {
  const { getApiHeaders } = await import('../lib/api');
  const response = await fetch('/api/challengeComplete', {
    method: 'GET',
    headers: await getApiHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status} - ${response.statusText}`);
  }

  return response.json();
};
