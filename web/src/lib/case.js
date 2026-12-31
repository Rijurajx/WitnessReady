import { useSearchParams } from 'react-router';
import { caseById, latenessCase } from '../../../src/cases/index.js';
import { useOwn } from './own.js';

/** The case in the page's address (?case=...). `caseFile` is null while someone's own case is missing or loading. */
export function useCase() {
  const [params, setParams] = useSearchParams();
  const own = useOwn();
  const id = params.get('case') === 'own' ? 'own' : (caseById(params.get('case')) ?? latenessCase).id;
  return { id, own, caseFile: id === 'own' ? own.caseFile : caseById(id), choose: (next) => setParams({ case: next }, { replace: true }) };
}

/** For history, which remembers only which case it was. */
export const pastCase = (id) => caseById(id) ?? { id: 'own', title: 'Your own case', employer: { name: 'Employer', voice: 'woman' } };

export const practiceLink = (id) => `/practice?case=${id}`;
