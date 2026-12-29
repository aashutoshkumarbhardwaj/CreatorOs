const Booking = require('../../model/meetingBooking');
const Event = require('../../model/eventType');
const User = require('../../model/user');
const Calendar = require('../googleCalendarService');
const { after } = require('./access');
const { Counter } = require('../../model/mcp');

function unavailable(status=409) {
  throw Object.assign(new Error('Check calendar connection and availability.'),{status});
}
async function calendarOwner(id) {
  const user = await User.findById(id).select('googleCalendarTokens name email');
  const tokens = user?.googleCalendarTokens;
  if (!Calendar.isConfigured() || !tokens?.isConnected || !tokens.accessToken || tokens.accessToken.startsWith('mock_') ||
      (tokens.expiryDate && tokens.expiryDate <= new Date())) unavailable(503);
  return user;
}
async function slot(userId,input) {
  const event = await Event.findOne({_id:input.eventTypeId,userId,isActive:true});
  if (!event) unavailable(404);
  const {days,timeZone,startTime,endTime} = event.availability;
  const start = new Date(input.startTime);
  const end = new Date(+start+event.duration*60000);
  const fmt = new Intl.DateTimeFormat('en-GB',{timeZone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const local = date => Object.fromEntries(fmt.formatToParts(date).map(p=>[p.type,p.value.toLowerCase()]));
  const a = local(start), b = local(end);
  if (start<=new Date() || start.getSeconds() || start.getMilliseconds() || !days.includes(a.weekday) || a.weekday!==b.weekday ||
    a.hour+':'+a.minute<startTime || b.hour+':'+b.minute>endTime) unavailable();
  if (await Booking.exists({userId,status:{$in:['scheduled','pending_sync']},
    startTime:{$lt:new Date(+end+event.bufferAfter*60000)},endTime:{$gt:new Date(+start-event.bufferBefore*60000)}})) unavailable();
  return {eventTypeId:event.id,title:event.title,startTime:start,endTime:end,timeZone,locationType:event.locationType,price:event.price};
}
async function invite(input,actor,binding) {
  const user = await calendarOwner(actor.id);
  const lock = 'meet:'+actor.id;
  try { await Counter.create({_id:lock,expiresAt:after(90)}); }
  catch (err) { if(err.code===11000) unavailable(); throw err; }
  try {
    const details = await slot(actor.id,input);
    if (details.price || JSON.stringify(details)!==binding.slot) unavailable();
    const booking = await Booking.create({ ...input,...details,userId:actor.id,status:'pending_sync' });
    // Preserve the pending booking for reconciliation if the provider times out.
    const result = await Calendar.createCalendarEvent(user,{...details,...input,notifyAttendee:true});
    if (!result.eventId || result.isMock) unavailable(503);
    booking.googleEventId=result.eventId;
    booking.meetingLink=result.meetingLink;
    booking.status='scheduled';
    await booking.save();
    return {id:booking.id,status:booking.status};
  } finally { await Counter.deleteOne({_id:lock}); }
}
module.exports = {slot,invite};
