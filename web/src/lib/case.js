import { useSearchParams } from 'react-router';
import { caseById, latenessCase } from '../../../src/cases/index.js';

/** The case in the page's address (?case=...), and a function that changes it. */
export function useCase() {
  const [params, setParams] = useSearchParams();
  const caseFile = caseById(params.get('case')) ?? latenessCase;
  const choose = (id) => setParams({ case: id }, { replace: true });
  return [caseFile, choose];
}

export const practiceLink = (caseFile) => `/practice?case=${caseFile.id}`;
