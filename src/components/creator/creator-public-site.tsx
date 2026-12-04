"use client";
// Public creator stylesheets belong to this entry, which public-site-client.tsx loads only for
// sites with the creator module. Server rendering lists them in the head before first paint.
import './creator-critical-styles';
import {SiteView,type SiteViewProps} from '@/components/site/site-view';
import {CreatorSite,CreatorSectionRenderer} from './creator-site';

/** Static creator sections make their CSS discoverable during SSR, before first paint.
 * The actual CMS remains behind the separate client-only editor boundary. */
const creatorComponents={site:CreatorSite,section:CreatorSectionRenderer};
export function CreatorPublicSiteView(props:SiteViewProps){return <SiteView {...props} creatorComponents={creatorComponents}/>;}
