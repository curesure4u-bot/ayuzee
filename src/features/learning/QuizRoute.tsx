import { Link, useSearchParams } from 'react-router-dom';
import { useAccountSession } from '../accounts/accountService';
import { identityFromAccount } from '../access/accountIdentity';
import { WorkspaceGuard } from '../access/Workspace';
import { grantedAccountRoles, isAccountRole, roleLabels, type AccountRole } from '../access/roles';
import { usePageSEO } from '@/hooks/usePageSEO';
import { LearningWorkspace } from './LearningWorkspace';
import '../wallet/wallet.css';
export default function QuizRoute({workspace}:{workspace?:AccountRole}){
 usePageSEO({title:'Your daily learning',noIndex:true});const state=useAccountSession(),identity=identityFromAccount(state),[params,setParams]=useSearchParams();
 const roles=grantedAccountRoles(identity?.roles??[]),requested=workspace??params.get('workspace'),role=requested??(roles.length===1?roles[0]:undefined);
 if(identity&&requested==null&&roles.length>1)return <main className="wallet-page"><h1>Choose your learning workspace</h1><div className="wallet-toolbar">{roles.map(role=><button key={role} onClick={()=>setParams({workspace:role})}>{roleLabels[role]}</button>)}</div><Link to="/account">Your account</Link></main>;
 const context=`${identity?.userId}:${role}:${state.revision}`;
 return <WorkspaceGuard role={role} feature="account.learning"><main className="wallet-page"><h1>Your learning</h1><Link to="/account">Your account</Link>{isAccountRole(role)&&<LearningWorkspace key={context} role={role} contextKey={context} ownerKey={`${identity?.userId}:${role}`} initial="quizzes"/>}</main></WorkspaceGuard>;
}
