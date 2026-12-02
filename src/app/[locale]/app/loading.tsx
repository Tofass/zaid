export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="skel" style={{ width: "40%", height: "2.5rem" }} />
      <div className="skel-rows">
        <span className="skel" /><span className="skel" /><span className="skel" /><span className="skel" />
      </div>
    </div>
  );
}
