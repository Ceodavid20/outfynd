import { Suspense } from 'react';
import Application from '../../components/application';
export default function Page(){return <Suspense fallback={<div className="initial"><img src="/brand/wordmark.svg" alt="outfynd"/></div>}><Application/></Suspense>;}
