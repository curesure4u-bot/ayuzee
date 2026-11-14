import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAccountSession } from '../accounts/accountService';
import { identityFromAccount } from '../access/accountIdentity';
import { WorkspaceGuard } from '../access/Workspace';
import { grantedAccountRoles, isAccountRole, roleLabels, type AccountRole } from '../access/roles';
import { LearningWorkspace } from './LearningWorkspace';
import { usePageSEO } from '@/hooks/usePageSEO';
export default function CourseRoute({workspace,embedded=false}:{workspace?:AccountRole;embedded?:boolean}){
 usePageSEO({title:'Your learning courses',noIndex:true});const state=useAccountSession(),identity=identityFromAccount(state),[params,setParams]=useSearchParams(),{slug}=useParams();const roles=grantedAccountRoles(identity?.roles??[]),requested=workspace??params.get('workspace'),role=requested??(roles.length===1?roles[0]:undefined),Root=embedded?'section':'main';
 if(identity&&requested==null&&roles.length>1)return <Root className="wallet-page"><h1>Choose your learning workspace</h1>{roles.map(role=><button className="shop-secondary" key={role} onClick={()=>setParams({workspace:role})}>{roleLabels[role]}</button>)}<Link to="/account">Your account</Link></Root>;
 const context=`${identity?.userId}:${role}:${state.revision}`;return <WorkspaceGuard role={role} feature="account.learning">{isAccountRole(role)&&<Root className="wallet-page"><h1>Your courses and learning</h1><Link to="/account">Your account</Link><LearningWorkspace key={context} role={role} contextKey={context} ownerKey={`${identity?.userId}:${role}`} requestedCourse={slug}/></Root>}</WorkspaceGuard>;
}
