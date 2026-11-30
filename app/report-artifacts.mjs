import {clientFacingReportHTML,adviserOnlyReportHTML} from './client-report.mjs';

export function clientReportArtifact(data){
 return {filename:`alfred-client-report-${data.preparedAt}.html`,mime:'text/html',content:clientFacingReportHTML(data)};
}
export function adviserReportArtifact(model){
 return {filename:`alfred-adviser-only-${model.person.id.slice(0,8)}.html`,mime:'text/html',content:adviserOnlyReportHTML(model)};
}
export function householdReportArtifact(household,html){
 if(!household?.id||!String(html).startsWith('<!doctype html>'))throw Error('Prepare the household report before download.');
 return {filename:`alfred-household-${household.id.slice(0,8)}.html`,mime:'text/html',content:html};
}
