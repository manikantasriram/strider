import { Doc } from './components/Chrome';

export default function NotFound() {
  return <Doc title="This page isn’t here" intro="It may have moved."><p><a href="/">Go to the home page</a> or <a href="/guide/">read the guide</a>.</p></Doc>;
}
