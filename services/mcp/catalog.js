const { z } = require('zod');
const { zodToJsonSchema } = require('zod-to-json-schema');
const { tools, executeTool } = require('../assistantToolRegistry');
const { origin } = require('./access');

const permissions = {
  'links:read':'View short links and generate QR codes',
  'links:write':'Request public links and redirect changes',
  'analytics:read':'Read click totals and measured traffic by date',
  'bio:read':'Read Smart Bio drafts and designs',
  'bio:draft':'Edit private Smart Bio drafts',
  'bio:publish_request':'Request publication or removal of Smart Bio',
  'pages:read':'Read Creator Pages, including private drafts',
  'pages:draft':'Create and edit private Creator Pages',
  'pages:publish_request':'Request Creator Page publication',
  'files:read':'View file names, sizes and visibility',
  'crm:read':'View contacts, brands, deal notes, contracts and media kits',
  'crm:write':'Manage contacts, deals and follow-ups',
  'finance:read':'View pipeline estimates, invoices, recorded payments and pricing',
  'ai:generate':'Send text to the configured CreatorOS AI provider and use generation quota',
  'content:read':'Read content drafts, calendar and brand voice',
  'content:write':'Edit content and request scheduling',
  'tasks:read':'View pending tasks',
  'tasks:write':'Create or update tasks',
  'dm:read':'Inspect connected accounts and message rules',
  'dm:write':'Draft rules and request activation or pausing',
  'inbox:read':'Read saved messages including sender and body',
  'inbox:write':'Mark, archive or restore saved messages',
  'meetings:read':'Read booking times and availability',
  'meetings:write':'Request booking changes',
  'notifications:read':'View notifications and preferences',
  'notifications:write':'Mark read and change quiet hours',
  offline_access:'Stay connected for up to 30 days'
};
const catalog = new Map();
function add(name, scope, mode, description, input, run, extra = {}) {
  if (!Object.hasOwn(permissions,scope) || catalog.has(name)) throw Error('Invalid tool policy: '+name);
  const schema = zodToJsonSchema(input,{ $refStrategy:'none' });
  delete schema.$schema;
  if (mode !== 'read') {
    schema.properties.requestKey = { type:'string', minLength:8, maxLength:100, description:'Unique per change. Reuse only when retrying identical input.' };
    schema.required = [...(schema.required || []),'requestKey'];
  }
  const publicTool = { name, description:(mode === 'review' ? 'Requests browser approval. ' : '')+description,
    inputSchema:schema, annotations:{ readOnlyHint:mode === 'read' && !extra.provider, destructiveHint:mode === 'review', idempotentHint:!extra.provider } };
  catalog.set(name,{ name, scope, mode, input, run, publicTool, ...extra });
}
function share(scope, mode, names, extra = {}) {
  for (const name of names.split(' ')) {
    const tool = tools[name];
    if (tool.risk === 'approval_required' && mode !== 'review') throw Error('Missing review policy');
    add(name,scope,mode,tool.description,tool.input,async (input,actor,binding) => {
      const { result } = await executeTool(name,input,actor,{ approved:mode === 'review', origin:origin(), ...binding });
      if (name === 'get_link_analytics') return { shortId:result.shortId, totalClicks:result.totalClicks, since:result.createdAt, source:'CreatorOS lifetime clicks' };
      if (name === 'publish_smart_bio' || name === 'publish_resource_page') {
        const base = name === 'publish_smart_bio' && (process.env.BIO_PUBLIC_ORIGIN || process.env.APP_URL || process.env.BASE_URL)
          ? require('../smartBioService').publicOrigin() || origin() : origin();
        return { ...result, publicUrl:base+result.publicPath };
      }
      if (scope === 'bio:draft') return { revision:result.revision, templateId:result.draft?.templateId, previewUrl:origin()+'/bio/preview'+(result.id ? '?page='+result.id : ''), published:false };
      if (name === 'generate_qr_code') return { shortId:result.shortId, passwordProtected:result.passwordProtected, expiresAt:result.expiresAt, png:result.dataUrl };
      return result;
    }, extra);
  }
}
share('analytics:read','read','get_link_analytics');
share('links:read','read','generate_qr_code');
share('bio:read','read','get_smart_bio');
share('bio:draft','write','add_bio_link reorder_bio_links change_bio_template update_bio_design update_smart_bio_draft',{ requires:['bio:read'] });
share('bio:publish_request','review','publish_smart_bio',{ requires:['bio:read'] });
share('pages:read','read','list_resource_pages');
share('pages:draft','write','create_resource_page');
share('pages:publish_request','review','publish_resource_page',{ requires:['pages:read'] });
share('dm:read','read','list_connected_accounts list_dm_workflows validate_dm_workflow');
share('dm:write','write','create_dm_workflow',{ requires:['dm:read'] });
share('dm:write','review','activate_dm_workflow pause_dm_workflow',{ requires:['dm:read'] });
share('crm:read','read','search_contacts get_crm_record');
share('crm:write','write','create_contact create_company create_deal update_deal_stage update_crm_record',{ requires:['crm:read'] });
share('crm:write','write','create_proposal',{ requires:['crm:read','pages:draft'] });
share('tasks:write','write','create_followup',{ requires:['crm:read','tasks:read'] });
share('tasks:read','read','list_pending_tasks');
share('finance:read','read','get_revenue_summary get_pipeline_analytics calculate_sponsorship_rate');
share('ai:generate','read','review_sponsorship_rate',{requires:['finance:read'],provider:true});
share('content:read','read','get_creator_profile');
share('content:read','read','list_content_items get_content_item list_content_folders');
share('content:write','write','save_content_draft create_content_folder');
share('content:write','write','update_content_draft update_content_folder',{ requires:['content:read'] });
share('content:write','write','update_brand_voice',{ requires:['content:read'] });

// Generated text stays in the response. It cannot schedule or publish anything.
share('ai:generate','read','generate_caption research_hashtags generate_hooks generate_video_script',{requires:['content:read'],provider:true});
share('ai:generate','read','suggest_resource_edit',{requires:['pages:read'],provider:true});
const internal = ['get_worker_health','get_agent_task_health'];
require('./workflows')(add);
function allowed(g, tool) {
  const disabled = (process.env.MCP_DISABLED_TOOLS || '').split(',').map(n => n.trim());
  if (tool?.provider && !require('../aiGateway').getStatus().configured) return false;
  return Boolean(tool && !disabled.includes(tool.name) && [tool.scope,...(tool.requires || [])].every(s => g.scopes.includes(s)));
}
module.exports = { catalog, permissions, allowed, internal };
