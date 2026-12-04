import { useState } from 'react';

export function CookoutDayCard() {
  const [riceOut, setRiceOut] = useState(false);
  return (
    <details className="hosting-cooking-day">
      <summary>Cooking day · One oven</summary>
      <p>A host’s checklist for the Casual Ghana Cookout. Checkmarks aren’t saved with your plan.</p>
      <ol>
        <li>
          <strong>Before guests arrive</strong>
          <label><input type="checkbox" /> Set out the Sobolo, serving dishes, and labeled condiments.</label>
          <label><input type="checkbox" /> Check guests’ dietary needs and ask someone to lead the grill.</label>
        </li>
        <li>
          <strong>Give Party Jollof the oven first</strong>
          <p>Follow the scratch recipe’s rice check. If the rice needs more time, keep the oven on Jollof.</p>
          <a href="#/recipe/VD-009" target="_blank" rel="noopener">Open Party Jollof recipe ↗</a>
          <label><input type="checkbox" checked={riceOut} onChange={event => setRiceOut(event.target.checked)} /> Rice passed its check and is out of the oven.</label>
          <p className="hosting-cooking-day-cue" role="status">{riceOut
            ? 'Oven free. Continue with the Kelewele plan if needed.'
            : 'Oven reserved for Party Jollof. Don’t switch it over yet.'}</p>
        </li>
        <li>
          <strong>When guests arrive</strong>
          <p>Offer Sobolo first if Kelewele isn’t ready. Arrival isn’t the cue to serve the main spread.</p>
        </li>
        <li>
          <strong>Set out the main spread when ready</strong>
          <label><input type="checkbox" /> Check that the dishes and serving utensils are ready before calling everyone to the table.</label>
        </li>
      </ol>
    </details>
  );
}
