export const GAS_URL = 'https://script.google.com/macros/s/AKfycbzz8pvfDqWsjo7lF_tcMrbbWtCNQUojbwf4C_DjB4crZeIE2uDJuXCXzY6DtVI7JutDEQ/exec';

export async function fetchGAS(params: Record<string, string>, retries = 3): Promise<any> {
  const queryString = new URLSearchParams({ ...params, t: Date.now().toString() }).toString();
  const url = `${GAS_URL}?${queryString}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      console.error('Failed to parse JSON response:', text);
      throw new Error('La respuesta del servidor no es un JSON válido');
    }
  } catch (error) {
    console.error('Error in fetchGAS:', error);
    if (retries > 0) {
      console.log(`Reintentando fetchGAS... (${retries} restantes)`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return fetchGAS(params, retries - 1);
    }
    throw error;
  }
}

export async function callGAS(action: string, data: any, retries = 2): Promise<{ success: boolean }> {
  try {
    const response = await fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, ...data }),
    });
    return { success: true };
  } catch (error) {
    console.error('Error in callGAS:', error);
    if (retries > 0) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return callGAS(action, data, retries - 1);
    }
    return { success: false };
  }
}
