import { useState } from 'react';
import { ChoiceField } from '../ui/ChoiceField';
import { StatusNotice } from '../ui/StatusNotice';

export function CookoutDayCard() {
  const [riceOut, setRiceOut] = useState(false);
  return (
    <details className="hosting-cooking-day">
      <summary>Cooking day · One oven</summary>
      <p>A host’s checklist for the Casual Ghana Cookout. Checkmarks aren’t saved with your plan.</p>
      <ol>
        <li>
          <strong>Before guests arrive</strong>
          <ChoiceField variant="inline" label="Set out the Sobolo, serving dishes, and labeled condiments." />
          <ChoiceField variant="inline" label="Check guests’ dietary needs and ask someone to lead the grill." />
        </li>
        <li>
          <strong>Give Party Jollof the oven first</strong>
          <p>Follow the scratch recipe’s rice check. If the rice needs more time, keep the oven on Jollof.</p>
          <a href="#/recipe/VD-009" target="_blank" rel="noopener">Open Party Jollof recipe ↗</a>
          <ChoiceField
            variant="inline"
            label="Rice passed its check and is out of the oven."
            checked={riceOut}
            onChange={event => setRiceOut(event.target.checked)}
          />
          <StatusNotice tone={riceOut ? 'success' : 'warning'} compact role="status">
            {riceOut
              ? 'Oven free. Continue with the Kelewele plan if needed.'
              : 'Oven reserved for Party Jollof. Don’t switch it over yet.'}
          </StatusNotice>
        </li>
        <li>
          <strong>When guests arrive</strong>
          <p>Offer Sobolo first if Kelewele isn’t ready. Arrival isn’t the cue to serve the main spread.</p>
        </li>
        <li>
          <strong>Set out the main spread when ready</strong>
          <ChoiceField variant="inline" label="Check that the dishes and serving utensils are ready before calling everyone to the table." />
        </li>
      </ol>
    </details>
  );
}
