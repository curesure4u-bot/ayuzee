import { z } from 'zod';
import { accountRoles } from '../access/roles';
export const question=z.object({id:z.string().uuid(),prompt:z.string().min(5).max(1000),choices:z.array(z.string().min(1).max(200)).min(2).max(6)}).strict();
export const quizResult=z.object({correct:z.number().int().min(0).max(10),total:z.number().int().min(1).max(10),coins:z.number().int().min(0).max(10000),scored_at:z.string().datetime({offset:true})}).strict().refine(value=>value.correct<=value.total);
export const quizAttempt=z.object({id:z.string().uuid(),day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),workspace:z.enum(accountRoles),expires_at:z.string().datetime({offset:true}),questions:z.array(question).min(1).max(10),result:quizResult.nullable()}).strict().refine(value=>new Set(value.questions.map(q=>q.id)).size===value.questions.length&&(!value.result||value.result.total===value.questions.length));
export const quizProgress=z.object({last_day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),streak:z.number().int().nonnegative(),best_streak:z.number().int().nonnegative(),completed:z.number().int().nonnegative(),correct:z.number().int().nonnegative(),answered:z.number().int().nonnegative()}).strict().refine(value=>value.best_streak>=value.streak&&value.correct<=value.answered);
export type QuizAttempt=z.infer<typeof quizAttempt>;
export type QuizProgress=z.infer<typeof quizProgress>;
export interface QuizSource{begin(signal?:AbortSignal):Promise<QuizAttempt>;attempt(id:string,signal?:AbortSignal):Promise<QuizAttempt>;submit(id:string,answers:number[]):Promise<QuizAttempt>;progress(signal?:AbortSignal):Promise<QuizProgress|null>}
