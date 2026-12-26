// Owner-only API executable. Keep the index in the caller's private Drive.
function workspace(request) {
  const owner = Session.getActiveUser().getEmail();
  if (!owner || owner !== Session.getEffectiveUser().getEmail()) throw Error('Unauthorized');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return transaction_(request, owner);
  } finally {
    lock.releaseLock();
  }
}

function transaction_(req, owner) {
  const tables = {
    Projects: ['projectId','projectName','ownerEmail','revision','updatedAt','driveFileId','sha256','size','archived'],
    Members: ['projectId','email','role'],
    Revisions: ['projectId','revision','driveFileId','sha256','size','requestId'],
    Assets: ['projectId','revision','driveFileId','sha256','size'],
    Activity: ['projectId','revision','updatedAt','email','action']
  };
  const properties = PropertiesService.getUserProperties();
  let id = properties.getProperty('indexId');
  if (!id) {
    if (req.action !== 'listProjects') throw Error('Open Project Home first');
    const sheets = Object.entries(tables).map(([title, fields], sheetId) => ({
      properties: {title, sheetId, gridProperties:{frozenRowCount:1}},
      data: [{rowData:[{values:cells_(fields)}]}]
    }));
    id = Sheets.Spreadsheets.create({properties:{title:'Focus 3D V2 — Private Index'},sheets}).spreadsheetId;
    properties.setProperty('indexId', id);
  }
  const index = Drive.Files.get(id,{fields:'ownedByMe,shared,trashed'});
  if (!index.ownedByMe || index.shared !== false || index.trashed) throw Error('Private index required');
  const rows = Sheets.Spreadsheets.Values.get(id,'Projects!A2:I',{valueRenderOption:'UNFORMATTED_VALUE'}).values || [];
  const projects = rows.map(row => Object.fromEntries(tables.Projects.map((key,i)=>[key,row[i]])));
  if (req.action === 'listProjects') return {projects:projects.filter(p=>p.ownerEmail===owner).map(p=>({...p,role:'owner'}))};
  const key = req.projectId;
  if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(key)) throw Error('Invalid project ID');
  const position = projects.findIndex(p=>p.projectId===key);
  const old = projects[position];
  if (old && old.ownerEmail !== owner) throw Error('Unauthorized');
  if (req.action === 'getProject' && old) return {...old,role:'owner'};
  const save = req.action === 'commitRevision';
  if (!save && (!old || !['archive','restore','rename'].includes(req.action))) throw Error('Invalid action');
  const name = req.action === 'rename' || save ? req.projectName : old.projectName;
  if (typeof name !== 'string' || !name.trim() || name.length > 250) throw Error('Invalid name');
  if (save) {
    if (!/^[a-f0-9-]{36}$/.test(req.requestId) || !/^[\w-]{10,200}$/.test(req.driveFileId)) throw Error('Invalid request');
    const history = Sheets.Spreadsheets.Values.get(id,'Revisions!A2:F').values || [];
    const prior = history.find(row=>row[5]===req.requestId);
    if (prior) {
      if (prior[0]!==key || prior[2]!==req.driveFileId || prior[3]!==req.sha256) throw Error('Request ID reused');
      return {revision:Number(prior[1])};
    }
    if (history.some(row=>row[2]===req.driveFileId)) throw Error('Snapshot already committed');
  }
  if (req.expectedRevision !== (old?.revision || 0)) return {conflict:true, revision:old?.revision || 0};
  const revision = req.expectedRevision + 1;
  const updatedAt = new Date().toISOString();
  const project = {...old, projectId:key, projectName:name.trim(), ownerEmail:owner, revision, updatedAt,
    archived:req.action==='archive' || (req.action!=='restore' && Boolean(old?.archived))};
  const requests = [];
  function append(sheetId, values) {
    requests.push({appendCells:{sheetId, rows:[{values:cells_(values)}], fields:'userEnteredValue'}});
  }
  if (save) {
    const file = Drive.Files.get(req.driveFileId,{fields:'ownedByMe,shared,trashed,sha256Checksum,size,mimeType'});
    if (!file.ownedByMe || file.shared!==false || file.trashed || file.mimeType!=='application/json' ||
        !file.sha256Checksum || file.sha256Checksum!==req.sha256 || Number(file.size)!==req.size) throw Error('Invalid private snapshot');
    Object.assign(project,{driveFileId:req.driveFileId,sha256:req.sha256,size:req.size});
    const snapshot = [key,revision,req.driveFileId,req.sha256,req.size];
    append(2,[...snapshot,req.requestId]);
    append(3,snapshot);
    if (!old) append(1,[key,owner,'owner']);
  }
  const values = tables.Projects.map(field=>project[field]);
  if (!old) append(0,values);
  else requests.push({updateCells:{start:{sheetId:0,rowIndex:position+1,columnIndex:0},
    rows:[{values:cells_(values)}],fields:'userEnteredValue'}});
  append(4,[key,revision,updatedAt,owner,req.action]);
  Sheets.Spreadsheets.batchUpdate({requests},id);
  return {revision};
}

function cells_(items) {
  return items.map(value=>({userEnteredValue:typeof value==='number' ? {numberValue:value}
    : typeof value==='boolean' ? {boolValue:value} : {stringValue:String(value)}}));
}
