'use strict';

const mongoose = require('mongoose');
const DAY = 86400000;
const MAX_TIME_MS = 2500;
const ROWS = 12;
const number = value => Number(value) || 0;
const sum = (rows, field) => rows.reduce((total, row) => total + number(row[field]), 0);
const day = date => new Date(date).toISOString().slice(0, 10);
const fail = (status, message) => Object.assign(new Error(message), {
  status
});
function options(input = {}) {
  const range = String(input.range || '30') === 'all' ? '365' : String(input.range || '30');
  if (!['7', '30', '90', '365'].includes(range)) throw fail(400, 'Choose 7, 30, 90 or 365 days.');
  const link = input.shortLinkId || input.link || '';
  const creatorId = input.creatorId || '';
  if (typeof link !== 'string' || link.length > 128 || typeof creatorId !== 'string' || creatorId && !mongoose.isValidObjectId(creatorId)) throw fail(400, 'Invalid analytics filter.');
  return {
    range,
    shortLinkId: link,
    creatorId
  };
}
function model(name, file) {
  require('../model/' + file);
  return mongoose.model(name);
}
function aggregate(Model, match, stages) {
  return Model.aggregate([{
    $match: match
  }, ...stages]).option({
    maxTimeMS: MAX_TIME_MS
  });
}
const first = rows => rows?.[0] || {};
const totalGroup = fields => ({
  $group: {
    _id: null,
    count: {
      $sum: 1
    },
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, {
      $sum: value
    }]))
  }
});
const scalar = (Model, match, fields) => aggregate(Model, match, [totalGroup(fields)]).then(first);
async function links(userId, filter, start, previous, now) {
  const Url = require('../model/url');
  const match = {
    userId,
    ...(filter ? {
      shortId: filter
    } : {})
  };
  const [data] = await aggregate(Url, match, [{
    $project: {
      shortId: 1,
      title: 1,
      redirectUrl: 1,
      totalClicks: 1,
      createdAt: 1,
      events: {
        $filter: {
          input: {
            $ifNull: ['$visitHistory', []]
          },
          as: 'v',
          cond: {
            $and: [{
              $gte: ['$$v.timestamp', previous]
            }, {
              $lte: ['$$v.timestamp', now]
            }]
          }
        }
      },
      partial: {
        $and: [{
          $gt: [{
            $ifNull: ['$totalClicks', 0]
          }, {
            $size: {
              $ifNull: ['$visitHistory', []]
            }
          }]
        }, {
          $or: [{
            $eq: [{
              $size: {
                $ifNull: ['$visitHistory', []]
              }
            }, 0]
          }, {
            $gte: [{
              $min: '$visitHistory.timestamp'
            }, previous]
          }]
        }]
      }
    }
  }, {
    $set: {
      current: {
        $filter: {
          input: '$events',
          as: 'v',
          cond: {
            $gte: ['$$v.timestamp', start]
          }
        }
      }
    }
  }, {
    $facet: {
      totals: [totalGroup({
        lifetime: '$totalClicks',
        period: {
          $size: '$current'
        },
        previous: {
          $subtract: [{
            $size: '$events'
          }, {
            $size: '$current'
          }]
        },
        partial: {
          $cond: ['$partial', 1, 0]
        }
      })],
      daily: [{
        $unwind: '$current'
      }, {
        $group: {
          _id: {
            $dateToString: {
              date: '$current.timestamp',
              format: '%Y-%m-%d',
              timezone: 'UTC'
            }
          },
          count: {
            $sum: 1
          }
        }
      }],
      sources: [{
        $unwind: '$current'
      }, {
        $group: {
          _id: {
            $ifNull: ['$current.source', 'unknown']
          },
          count: {
            $sum: 1
          }
        }
      }, {
        $sort: {
          count: -1
        }
      }, {
        $limit: 10
      }],
      hours: [{
        $unwind: '$current'
      }, {
        $group: {
          _id: {
            weekday: {
              $dayOfWeek: {
                date: '$current.timestamp',
                timezone: 'UTC'
              }
            },
            hour: {
              $hour: {
                date: '$current.timestamp',
                timezone: 'UTC'
              }
            }
          },
          count: {
            $sum: 1
          }
        }
      }],
      rows: [{
        $set: {
          periodClicks: {
            $size: '$current'
          }
        }
      }, {
        $sort: {
          periodClicks: -1,
          totalClicks: -1,
          _id: 1
        }
      }, {
        $limit: ROWS
      }, {
        $project: {
          events: 0,
          current: 0,
          partial: 0
        }
      }]
    }
  }]);
  if (filter && !data?.totals?.length) throw fail(404, 'This short link is not available in your workspace.');
  return {
    ...first(data?.totals),
    daily: data?.daily || [],
    sources: data?.sources || [],
    hours: data?.hours || [],
    rows: data?.rows || []
  };
}
async function pages(userId, start, now) {
  const Page = require('../model/resourcePage');
  const [data] = await aggregate(Page, {
    userId
  }, [{
    $project: {
      title: 1,
      slug: 1,
      status: 1,
      publishedAt: 1,
      viewCount: 1,
      publishedContent: {
        $cond: [{
          $ne: [{
            $ifNull: ['$publishedContent', null]
          }, null]
        }, true, false]
      },
      tracking: '$viewTrackingSince',
      days: {
        $objectToArray: {
          $ifNull: ['$dailyViews', {}]
        }
      }
    }
  }, {
    $set: {
      periodViews: {
        $sum: {
          $map: {
            input: {
              $filter: {
                input: '$days',
                as: 'd',
                cond: {
                  $and: [{
                    $gte: ['$$d.k', day(start)]
                  }, {
                    $lte: ['$$d.k', day(now)]
                  }]
                }
              }
            },
            as: 'd',
            in: '$$d.v'
          }
        }
      }
    }
  }, {
    $facet: {
      totals: [{
        $group: {
          _id: null,
          count: {
            $sum: 1
          },
          published: {
            $sum: {
              $cond: [{
                $eq: ['$status', 'published']
              }, 1, 0]
            }
          },
          views: {
            $sum: '$viewCount'
          },
          period: {
            $sum: '$periodViews'
          },
          tracking: {
            $min: '$tracking'
          },
          unattributed: {
            $sum: {
              $cond: [{
                $gt: ['$viewCount', {
                  $sum: '$days.v'
                }]
              }, 1, 0]
            }
          }
        }
      }],
      daily: [{
        $unwind: '$days'
      }, {
        $match: {
          'days.k': {
            $gte: day(start),
            $lte: day(now)
          }
        }
      }, {
        $group: {
          _id: '$days.k',
          count: {
            $sum: '$days.v'
          }
        }
      }],
      rows: [{
        $match: {
          status: 'published',
          publishedContent: true
        }
      }, {
        $sort: {
          periodViews: -1,
          viewCount: -1,
          _id: 1
        }
      }, {
        $limit: ROWS
      }, {
        $project: {
          days: 0
        }
      }]
    }
  }]);
  return {
    ...first(data?.totals),
    daily: data?.daily || [],
    rows: data?.rows || []
  };
}
async function files(userId) {
  const [vault, uploads] = await Promise.all([aggregate(require('../model/vaultFile'), {
    userId
  }, [{
    $facet: {
      totals: [totalGroup({
        bytes: '$size',
        downloads: '$downloads'
      })],
      rows: [{
        $sort: {
          downloads: -1,
          _id: 1
        }
      }, {
        $limit: ROWS
      }, {
        $project: {
          originalName: 1,
          downloads: 1,
          size: 1,
          visibility: 1
        }
      }]
    }
  }]).then(first), scalar(require('../model/upload'), {
    userId,
    folder: {
      $ne: 'smart-bio'
    }
  }, {
    bytes: '$size'
  })]);
  const totals = first(vault.totals);
  return {
    count: number(totals.count) + number(uploads.count),
    bytes: number(totals.bytes) + number(uploads.bytes),
    downloads: number(totals.downloads),
    rows: vault.rows || []
  };
}
async function bio(userId, start, now) {
  const profiles = await require('../model/bioProfile').find({
    userId
  }).select('_id handle name schemaVersion stats links publishingStatus').limit(101).maxTimeMS(MAX_TIME_MS).lean();
  if (profiles.length > 100) throw fail(503, 'Bio profile limit exceeded; an operator must review this account.');
  const ids = profiles.filter(p => p.schemaVersion === 2).map(p => p._id);
  let events = {};
  if (ids.length) {
    [events] = await aggregate(require('../model/bioAnalyticsEvent'), {
      pageId: {
        $in: ids
      },
      timestamp: {
        $gte: new Date(now - 180 * DAY),
        $lte: now
      }
    }, [{
      $facet: {
        first: [{
          $group: {
            _id: null,
            at: {
              $min: '$timestamp'
            }
          }
        }],
        firstByPage: [{ $group: { _id:'$pageId', at:{$min:'$timestamp'} } }],
        daily: [{
          $match: {
            timestamp: {
              $gte: start
            }
          }
        }, {
          $group: {
            _id: {
              date: {
                $dateToString: {
                  date: '$timestamp',
                  format: '%Y-%m-%d',
                  timezone: 'UTC'
                }
              },
              type: '$type'
            },
            count: {
              $sum: 1
            }
          }
        }],
        rows: [{
          $match: {
            timestamp: {
              $gte: start
            }
          }
        }, {
          $group: {
            _id: '$pageId',
            views: {
              $sum: {
                $cond: [{
                  $eq: ['$type', 'view']
                }, 1, 0]
              }
            },
            clicks: {
              $sum: {
                $cond: [{
                  $eq: ['$type', 'click']
                }, 1, 0]
              }
            }
          }
        }]
      }
    }]);
  }
  const byId = new Map((events.rows || []).map(row => [String(row._id), row]));
  const baselines=new Map((events.firstByPage||[]).map(row=>[String(row._id),row.at]));
  return {
    count: profiles.length,
    views: profiles.some(p=>p.schemaVersion===2)?null:profiles.reduce((n, p) => n + number(p.stats?.views), 0),
    clicks: profiles.some(p=>p.schemaVersion===2)?null:profiles.reduce((n, p) => n + number(p.stats?.clicks), 0),
    links: profiles.some(p=>p.schemaVersion===2)?null:profiles.reduce((n, p) => n + (p.links?.length || 0), 0),
    first: events.first?.[0]?.at || null,
    daily: events.daily || [],
    status: !ids.length ? 'not_configured' : events.first?.length ? 'observed' : 'no_observed_events',
    partial:profiles.some(p=>p.schemaVersion!==2||!baselines.has(String(p._id))),
    rows: profiles.map(p => ({
      id: String(p._id),
      handle: p.handle,
      name: p.name,
      status: p.publishingStatus,
      views: p.schemaVersion===2&&baselines.has(String(p._id)) ? byId.get(String(p._id))?.views || 0 : null,
      clicks: p.schemaVersion===2&&baselines.has(String(p._id)) ? byId.get(String(p._id))?.clicks || 0 : null,
      lifetimeViews: p.schemaVersion===2?null:number(p.stats?.views),
      lifetimeClicks: p.schemaVersion===2?null:number(p.stats?.clicks)
    })).sort((a, b) => b.views - a.views).slice(0, ROWS)
  };
}
async function social(userId, selected) {
  const Creator = require('../model/creator');
  const creators = await Creator.find({
    userId,
    ...(selected ? {
      _id: selected
    } : {})
  }).select('_id username platform followersCount').limit(101).maxTimeMS(MAX_TIME_MS).lean();
  if (selected && !creators.length) throw fail(404, 'This social account is not available in your workspace.');
  if (creators.length > 100) throw fail(503, 'Social account limit exceeded.');
  const ids = creators.map(c => c._id);
  const [posts, snapshot] = await Promise.all([ids.length ? scalar(model('Post', 'post'), {
    creatorId: {
      $in: ids
    }
  }, {
    views: '$views',
    likes: '$likes',
    comments: '$comments'
  }) : {}, ids.length ? require('../model/analyticsSnapshot').findOne({
    creatorId: {
      $in: ids
    }
  }).select('followers snapshotDate').sort({
    snapshotDate: -1,
    _id: -1
  }).maxTimeMS(MAX_TIME_MS).lean() : null]);
  return {
    posts,
    followers: snapshot?.followers ?? null,
    accounts: creators.map(c => ({
      id: String(c._id),
      username: c.username,
      platform: c.platform
    }))
  };
}

// Bound concurrent source loaders; counts and limited rows never return visit histories.
async function sections(loaders) {
  const pending = Object.entries(loaders),
    values = {},
    issues = [];
  let fatal;
  await Promise.all(Array.from({
    length: 4
  }, async () => {
    while (pending.length) {
      const [name, load] = pending.shift();
      try {
        values[name] = await load();
      } catch (error) {
        if (error.status === 400 || error.status === 404) fatal = error;
        values[name] = null;
        issues.push(name);
      }
    }
  }));
  if (fatal) throw fatal;
  return {
    values,
    issues
  };
}
async function build(user, input = {}) {
  const filter = options(input),
    days = Number(filter.range),
    now = new Date();
  const start = new Date((Math.floor(now / DAY) - days + 1) * DAY),
    previous = new Date(start - days * DAY);
  const active = process.env.USE_MOCK_DB !== 'true' && mongoose.connection.readyState === 1 && mongoose.isValidObjectId(user);
  const userId = active ? new mongoose.Types.ObjectId(String(user)) : null;
  const loaders = active ? {
    links: () => links(userId, filter.shortLinkId, start, previous, now),
    bio: () => bio(userId, start, now),
    pages: () => pages(userId, start, now),
    files: () => files(userId),
    social: () => social(userId, filter.creatorId),
    crm: () => aggregate(require('../model/crmDeal'), {
      creatorId: userId
    }, [{
      $group: {
        _id: '$stage',
        count: {
          $sum: 1
        }
      }
    }]),
    dm: () => scalar(require('../model/dmTrigger'), {
      creatorId: userId
    }, {
      active: {
        $cond: ['$isActive', 1, 0]
      }
    }),
    content: () => aggregate(model('ContentOs', 'contentOs'), {
      userId
    }, [{
      $group: {
        _id: '$status',
        count: {
          $sum: 1
        }
      }
    }])
  } : {};
  const {
    values: v,
    issues
  } = await sections(loaders);
  if (!active) issues.push('links', 'bio', 'pages', 'files', 'social', 'crm', 'dm', 'content');
  const l = v.links || {},
    b = v.bio || {},
    p = v.pages || {},
    f = v.files || {},
    s = v.social || {};
  const dates = Array.from({
    length: days
  }, (_, i) => day(new Date(start.getTime() + i * DAY)));
  const linkDays = new Map((l.daily || []).map(r => [r._id, r.count]));
  const bioDays = new Map((b.daily || []).map(r => [`${r._id.date}:${r._id.type}`, r.count]));
  const pageDays = new Map((p.daily || []).map(r => [r._id, r.count]));
  const bioStart = b.first ? day(b.first) : null;
  const pageStart = p.tracking ? day(new Date(Math.max(new Date(p.tracking).getTime(), (Math.floor(now / DAY) - 59) * DAY))) : null;
  const charts = {
    labels: dates.map(d => new Date(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    })),
    clicks: dates.map(d => v.links ? number(linkDays.get(d)) : null),
    bioViews: dates.map(d => bioStart && d >= bioStart ? number(bioDays.get(d + ':view')) : null),
    bioClicks: dates.map(d => bioStart && d >= bioStart ? number(bioDays.get(d + ':click')) : null),
    pageViews: dates.map(d => pageStart && d >= pageStart ? number(pageDays.get(d)) : null)
  };
  const countSeries = key => charts[key].some(Number.isFinite) ? charts[key].reduce((n, x) => n + number(x), 0) : null;
  const periodBioViews = countSeries('bioViews'),
    periodBioClicks = countSeries('bioClicks');
  const matrix = Array.from({
    length: 7
  }, () => Array(24).fill(0));
  for (const row of l.hours || []) matrix[row._id.weekday - 1][row._id.hour] = row.count;
  const peak = Math.max(0, ...matrix.flat());
  const crm = Object.fromEntries((v.crm || []).map(r => [r._id, r.count]));
  const content = Object.fromEntries((v.content || []).map(r => [r._id, r.count]));
  const deals = sum(v.crm || [], 'count'),
    won = number(crm.closed_won),
    totalViews = v.bio && b.views!==null && v.pages && s.posts ? number(b.views) + number(p.views) + number(s.posts?.views) : null;
  const totalClicks = v.links && v.bio && b.clicks!==null ? number(l.lifetime) + number(b.clicks) : null;
  const conversion = deals ? Math.round(won / deals * 1000) / 10 : null;
  const totalFiles = v.files ? number(f.count) : null;
  const engagement = number(s.posts?.views) ? Math.round((number(s.posts.likes) + number(s.posts.comments)) / s.posts.views * 10000) / 100 : null;
  const linkRows = (l.rows || []).map(row => ({
    id: String(row._id),
    title: row.title || row.redirectUrl || row.shortId,
    shortId: row.shortId,
    period: number(row.periodClicks),
    lifetime: number(row.totalClicks),
    url: '/my-links?search=' + encodeURIComponent(row.shortId)
  }));
  const pageRows = (p.rows || []).map(row => ({
    id: String(row._id),
    title: row.title,
    period: number(row.periodViews),
    lifetime: number(row.viewCount),
    url: '/resources/' + encodeURIComponent(row.slug)
  }));
  const topContent = [...linkRows.map(r => ({
    ...r,
    source: 'Titli Shortener',
    sourceType: 'link',
    metrics: r.period + ' recorded clicks',
    score: r.period,
    date: ''
  })), ...pageRows.map(r => ({
    ...r,
    source: 'Pages & Files',
    sourceType: 'page',
    metrics: r.period + ' recorded views',
    score: r.period,
    date: ''
  }))].sort((a, b) => b.score - a.score).slice(0, ROWS);
  return {
    selectedRange: filter.range,
    rangeDays: days,
    generatedAt: now.toISOString(),
    lastUpdated: now.toLocaleString('en-US', {
      timeZone: 'UTC'
    }),
    scope: filter,
    issues,
    period: {
      start: start.toISOString(),
      end: now.toISOString(),
      timezone: 'UTC',
      previousStart: previous.toISOString(),
      dates
    },
    summaryCards: {
      traffic: {
        value: v.links ? number(l.period) : null,
        growth: number(l.previous) && !l.partial ? Math.round((number(l.period) - l.previous) / l.previous * 1000) / 10 : null
      },
      clicks: {
        value: totalClicks,
        growth: null
      },
      views: {
        value: totalViews,
        growth: null
      },
      pages: {
        value: v.pages ? number(p.views) : null,
        published: number(p.published),
        total: number(p.count)
      },
      downloads: {
        value: v.files ? number(f.downloads) : null,
        growth: null
      },
      uploads: {
        value: totalFiles,
        storageMB: v.files ? (number(f.bytes) / 1048576).toFixed(1) : null
      },
      followers: {
        value: s.followers ?? null,
        growth: null
      },
      conversions: {
        value: v.crm ? won : null,
        rate: conversion,
        growth: null
      },
      revenue: {
        value: null,
        growth: null
      },
      engagementRate: {
        value: engagement,
        growth: null
      }
    },
    moduleMetrics: {
      urlShortener: {
        totalLinks: v.links ? number(l.count) : null,
        totalClicks: v.links ? number(l.lifetime) : null
      },
      smartBio: {
        pages: v.bio ? number(b.count) : null,
        views: v.bio ? b.views : null,
        clicks: v.bio ? b.clicks : null,
        links: v.bio ? b.links : null,
        handle: b.rows?.[0]?.handle || null
      },
      resourcePages: {
        totalPages: v.pages ? number(p.count) : null,
        publishedPages: v.pages ? number(p.published) : null,
        draftPages: v.pages ? number(p.count) - number(p.published) : null,
        totalViews: v.pages ? number(p.views) : null
      },
      fileUpload: {
        totalFiles,
        storageMB: v.files ? (number(f.bytes) / 1048576).toFixed(1) : null,
        downloads: v.files ? number(f.downloads) : null
      },
      creatorCrm: {
        deals: v.crm ? deals : null,
        closedWon: v.crm ? won : null,
        conversionRate: conversion,
        revenue: null,
        pipeline: crm
      },
      dmAutomation: {
        activeTriggers: v.dm ? number(v.dm.active) : null,
        totalTriggers: v.dm ? number(v.dm.count) : null,
        executions: null
      },
      contentOs: {
        ideas: v.content ? number(content.idea) : null,
        scheduled: v.content ? number(content.scheduled) : null,
        published: v.content ? number(content.published) + number(s.posts?.count) : null,
        engagementRate: engagement
      }
    },
    sources: {
      links: {
        status: v.links ? 'observed' : 'unavailable',
        partial: Boolean(l.partial),
        period: number(l.period),
        previous: number(l.previous)
      },
      smartBioEvents: {
        status: v.bio ? b.status : 'unavailable',
        retentionDays: 180,
        firstObservedAt: b.first || null
      },
      pages: {
        status: v.pages ? 'observed' : 'unavailable',
        retentionDays: 60,
        firstObservedAt: pageStart,
        unattributed: number(p.unattributed)
      },
      speed: {
        status: 'unavailable',
        reason: 'Creator-specific performance telemetry is not connected.'
      }
    },
    report: {
      bioViews: periodBioViews,
      bioClicks: periodBioClicks,
      bioCtr: periodBioViews ? Math.round(periodBioClicks / periodBioViews * 1000) / 10 : null,
      pageViews: countSeries('pageViews'),
      partialBio: Boolean(b.partial) || !bioStart || bioStart > dates[0],
      partialPages: !pageStart || pageStart > dates[0]
    },
    tables: {
      links: linkRows,
      bios: b.rows || [],
      pages: pageRows,
      files: f.rows || []
    },
    socialAccounts: s.accounts || [],
    charts,
    heatmap: {
      matrix: matrix.map(row => row.map(n => peak ? Math.round(n / peak * 100) : 0)),
      days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      hours: Array.from({
        length: 24
      }, (_, i) => i + ':00')
    },
    topContent,
    topPosts: topContent,
    breakdown: {
      source: Object.fromEntries((l.sources || []).map(r => [r._id, r.count]))
    },
    telemetry: null,
    totalClicks
  };
}
module.exports = {
  build,
  options,
  MAX_TIME_MS,
  ROWS
};
