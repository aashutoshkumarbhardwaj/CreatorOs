'use strict';
const {build}=require('../services/analyticsWorkspace');

// Compatibility contract for existing consumers. No full histories leave MongoDB.
async function getLiveCounts(userId) {
  const data=await require('../services/analyticsCache').summary(userId);
  return {totalClicks:data.summaryCards.clicks.value,totalViews:data.summaryCards.views.value,
    totalDownloads:data.summaryCards.downloads.value,totalRevenue:null,
    activeTriggers:data.moduleMetrics.dmAutomation.activeTriggers};
}
module.exports={buildUnifiedAnalyticsData:build,getLiveCounts};
