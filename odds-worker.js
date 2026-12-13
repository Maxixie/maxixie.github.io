importScripts("engine.js");
self.onmessage = ({data:{id, cards, opponents, trials}}) => {
  try {
    const result = Poker.odds(cards, opponents, trials);
    self.postMessage({id, result});
  } catch (e) { self.postMessage({id,error:true}); }
};
