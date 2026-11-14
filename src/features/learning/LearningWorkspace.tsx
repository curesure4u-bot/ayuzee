import { useMemo, useState } from 'react';
import type { AccountRole } from '../access/roles';
import { CoursePanel } from './CoursePanel';
import { CourseAuthoring } from './CourseAuthoring';
import { LibraryPanel } from './LibraryPanel';
import { RewardsPanel } from './RewardsPanel';
import { QuizPanel } from './QuizPanel';
import { courseSource, librarySource, quizSource, rewardsSource } from './service';
type Area='courses'|'library'|'quizzes'|'rewards'|'author'|'review';
export function LearningWorkspace({role,contextKey,ownerKey,initial='courses',requestedCourse}:{role:AccountRole;contextKey:string;ownerKey:string;initial?:Area;requestedCourse?:string}){
 const[area,setArea]=useState<Area>(initial),course=useMemo(()=>courseSource(role),[role]),library=useMemo(()=>librarySource(role),[role]),quiz=useMemo(()=>quizSource(role),[role]),rewards=useMemo(()=>rewardsSource(role),[role]);
 const areas:Array<[Area,string]>=[['courses','Courses'],['library','My library'],['quizzes','Daily quiz'],['rewards','Coin rewards']];if(role==='doctor'||role==='content_admin')areas.push(['author','My course drafts']);if(role==='content_admin')areas.push(['review','Assigned course review']);
 return <><nav className="learning-panel" aria-label="Learning areas">{areas.map(([key,label])=><button key={key} aria-pressed={area===key} onClick={()=>setArea(key)}>{label}</button>)}</nav>{area==='courses'?<CoursePanel source={course} contextKey={contextKey} ownerKey={ownerKey} requestedCourse={requestedCourse}/>:area==='library'?<LibraryPanel source={library} contextKey={contextKey}/>:area==='quizzes'?<QuizPanel source={quiz} contextKey={contextKey}/>:area==='rewards'?<RewardsPanel source={rewards} contextKey={contextKey}/>:area==='author'&&(role==='doctor'||role==='content_admin')?<CourseAuthoring source={course} contextKey={contextKey} ownerKey={ownerKey}/>:area==='review'&&role==='content_admin'?<CourseAuthoring source={course} contextKey={contextKey} ownerKey={ownerKey} reviewer/>:null}</>;
}
