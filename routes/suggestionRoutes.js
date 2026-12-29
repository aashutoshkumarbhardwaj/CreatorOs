const express = require('express');
const router = express.Router();
const { getPage, getSuggestions } = require('../controller/suggestionController');
const { generateSuggestionValidator } = require('../middleware/validators');
router.use((req,res,next)=>{
  const account=req.verifiedAccount || req.user;
  if(account) res.locals.user={...account,id:req.user.id,initials:(account.name || 'Creator').slice(0,1).toUpperCase()};
  next();
});


/**
 * @swagger
 * /:
 *   get:
 *     summary: GET request for /
 *     description: Retrieves the main resource or renders the root page.
 *     responses:
 *       200:
 *         description: Successful response
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
router.get('/', getPage);

/**
 * @swagger
 * /:
 *   post:
 *     summary: POST request for /
 *     description: Creates a new resource at the root endpoint.
 *     responses:
 *       200:
 *         description: Successful response
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
const { aiGenerationLimiter } = require('../middleware/rateLimiters');
const { preventContributorWrites } = require('../middleware/auth');

router.post('/', aiGenerationLimiter, generateSuggestionValidator, getSuggestions);
router.post('/drafts', preventContributorWrites, async (req,res,next)=>{
  try {
    const item=await require('../services/captionStudio').saveDraft(req.user.id,req.body);
    res.status(201).json({success:true,item:{_id:String(item._id),title:item.title,platform:item.platform},editPath:'/services/content-os'});
  } catch(error) {
    if(error.name==='ZodError') return res.status(400).json({success:false,message:error.issues[0]?.message || 'Invalid draft.'});
    if(error.status===409) return res.status(409).json({success:false,message:error.message});
    next(error);
  }
});

module.exports = router;
