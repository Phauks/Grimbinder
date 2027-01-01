/** What the root layout loads once the app is idle: alone, so the layout names one file, not all it needs. */
export const surveyHere = () => import('./SurveyHere.svelte').then((module) => module.default);
