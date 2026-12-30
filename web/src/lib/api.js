import { useCallback, useEffect, useState } from 'react';

/** Calls the WitnessReady API. Throws an Error with `status` and `fields` when it fails. */
export async function api(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error("We can’t reach WitnessReady. Check your connection and try again."), { fields: {} });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error ?? 'Something went wrong. Please try again.'), { status: response.status, fields: data.fields ?? {} });
  }
  return data;
}

/** Loads one GET endpoint. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null });
  const load = useCallback(() => {
    let current = true;
    setState({ data: null, error: null });
    api('GET', path).then(
      (data) => current && setState({ data, error: null }),
      (error) => current && setState({ data: null, error }),
    );
    return () => (current = false);
  }, [path]);
  useEffect(load, [load]);
  return { ...state, loading: !state.data && !state.error, reload: load };
}

/** Runs one form submission: loading state, field errors and a general error. */
export function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: '', fields: {} });
  const submit = async (event) => {
    event.preventDefault();
    if (state.busy) return;
    const form = event.currentTarget;
    setState({ busy: true, error: '', fields: {} });
    try {
      await action(Object.fromEntries(new FormData(form)), form);
      setState({ busy: false, error: '', fields: {} });
    } catch (error) {
      const fields = error.fields ?? {};
      const named = Object.keys(fields).find((name) => form.elements[name]);
      setState({ busy: false, error: named ? '' : error.message, fields });
      if (named) form.elements[named].focus();
    }
  };
  return { ...state, submit };
}
