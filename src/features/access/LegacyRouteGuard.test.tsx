import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LegacyRouteGuard from './LegacyRouteGuard';
import type { AccountSnapshot } from '../accounts/sessionStore';
import { sessionFor } from '@/test/accountFixtures';
const mock=vi.hoisted(()=>({state:{} as AccountSnapshot,member:false}));
vi.mock('../accounts/accountService',()=>({useAccountSession:()=>mock.state}));
vi.mock('./useHospitalMembership',()=>({useHospitalMembership:()=>({selected:mock.member?{role:'nurse',modules:['nursing']}:undefined,loading:false,error:null})}));
afterEach(cleanup);
function show(path:string,roles:string[]){mock.state={session:sessionFor('synthetic'),account:{roles,fullName:'Synthetic',requestedRole:'patient',completedAt:'2026-11-05'},loading:false,error:null,revision:1};return render(<MemoryRouter initialEntries={[path]}><LegacyRouteGuard><p>Private child mounted</p></LegacyRouteGuard></MemoryRouter>);}
describe('all legacy routes receive a shared guard before child effects mount',()=>{
  it('denies another role’s direct URL without mounting its private content',()=>{show('/doctor/patients',['patient']);expect(screen.queryByText('Private child mounted')).not.toBeInTheDocument();});
  it('allows the explicit profession and removes content after role revocation',()=>{const view=show('/doctor/patients',['doctor']);expect(screen.getByText('Private child mounted')).toBeInTheDocument();mock.state={...mock.state,account:{...mock.state.account!,roles:['patient']},revision:2};view.rerender(<MemoryRouter initialEntries={['/doctor/patients']}><LegacyRouteGuard><p>Private child mounted</p></LegacyRouteGuard></MemoryRouter>);expect(screen.queryByText('Private child mounted')).not.toBeInTheDocument();});
  it('does not let a nursing membership open finance or pharmacy routes',()=>{mock.member=true;show('/hms/accounts',['patient']);expect(screen.queryByText('Private child mounted')).not.toBeInTheDocument();});
  it('requires a real hospital membership instead of a super administrator title',()=>{mock.member=false;const view=show('/hms/nursing',['super_admin']);expect(screen.queryByText('Private child mounted')).not.toBeInTheDocument();mock.member=true;view.rerender(<MemoryRouter initialEntries={['/hms/nursing']}><LegacyRouteGuard><p>Private child mounted</p></LegacyRouteGuard></MemoryRouter>);expect(screen.getByText('Private child mounted')).toBeInTheDocument();});
});
