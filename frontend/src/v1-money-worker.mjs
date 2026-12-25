import { timeline } from './v1-money-score.mjs';

self.onmessage = ({data}) => {
  try {
    self.postMessage(timeline(data.resources,data.birth));
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
