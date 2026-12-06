import loadingVideo from './loading.mov';

export default function Loading({ label = 'Loading' }) {
    return <div className="loading-state" role="status" aria-label={label}>
        <video className="loading-video" src={loadingVideo} autoPlay loop muted playsInline aria-hidden="true" />
        <span className="sr-only">{label}</span>
    </div>;
}
