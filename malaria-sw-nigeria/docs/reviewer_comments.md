# Comments to the Author

**Manuscript:** *Climate-Driven Transmission Dynamics and Forecasting of Malaria
in South-West Nigeria* (Methods and Results)

**Recommendation:** Minor to moderate revision.

Thank you for an enjoyable and well-executed paper. The work is clearly written,
the methods are transparent, and — unusually — the entire analysis is
reproducible from open data, which I applaud. The central idea of separating
*climatic suitability* from *residual transmission intensity* is elegant and
genuinely useful, and the honest, balanced treatment of the study's limitations
is a model of good scientific practice. I expect this to make a nice contribution
once a few points are addressed, none of which requires fundamental changes to
the approach. My suggestions are offered in that constructive spirit.

---

## Main suggestions

**1. Clarify the status of the forecasting comparison.** The forecasting
evaluation (§3.4) is conducted against the mechanistic model's own hindcast,
which the authors commendably flag. Because this makes the comparison a
controlled simulation rather than a test against observed cases, I would simply
encourage the authors to signpost this even more prominently — e.g., label the
section as a proof-of-concept or simulation experiment in the heading and the
abstract — so no reader could mistake the skill values for empirical real-world
performance. If routine case data (DHIS2/NMEP) can be obtained, even for a
subset of states, re-running the comparison on it would substantially strengthen
the paper; but the framework contribution stands on its own if that is not
feasible.

**2. Add a note on calibration identifiability.** Fitting one parameter (m₀) to
one target reproduces PfPR essentially exactly, which demonstrates that the model
can match the data rather than that it has been independently validated. A sentence
making this explicit — and, if possible, a light out-of-sample check (for
instance, comparing simulated prevalence against the MAP survey observations in
the states where they exist) — would reassure readers and pre-empt questions.

**3. Consider a second climate scenario for the forecasts.** Treating climate as
known over the horizon is a reasonable and clearly stated choice. It would be
informative to add one scenario in which future climate is replaced by its
climatological mean, to bracket how much of the skill depends on perfect climate
information. This is a modest addition that would make the forecasting section
more complete.

**4. The age-standardisation factor could be refined.** The fixed 0.83 factor is a
sensible simplification; since Smith et al. (2007) provide a prevalence-dependent
relationship, the authors might either apply it or add a short sensitivity check
showing that the main conclusions are insensitive to this choice. Either would be
sufficient.

**5. Validate (or gently reframe) the seasonal timing.** The simulated
December peak and April trough are a clear and interesting prediction. Since
seasonal timing is clinically actionable, it would be valuable to compare it
against an external reference (published case seasonality or entomological data
for the region) where available. If such a comparison is out of scope, a sentence
framing the timing as a model-derived expectation to be tested would suffice.

**6. A word on model structure for high-transmission settings.** The SEIRS
formulation works well here after the recovery/immunity parameters were set to
span the observed prevalence range. A brief justification of this structure for a
holoendemic setting — or a note acknowledging that superinfection and acquired
immunity are simplified — would round out the Methods. No re-modelling is
necessary for this contribution.

---

## Minor points

1. With six spatial units, the m₀–PfPR correlation is necessarily based on a
   small sample; a brief caveat on statistical power would be appropriate.
2. Please state how the few tuned constants (e.g., the rainfall half-saturation
   and immunity-loss rate) were chosen, for reproducibility.
3. In Table 2, consider separating seasonal and interannual components of the
   temperature *SD*, or noting that both are included.
4. Please give the reference list a verification pass; the WHO entry cites the
   GHO API rather than the *World Malaria Report*, and volume/page details should
   be confirmed.
5. Reporting RMSE in percentage points alongside prevalence units would aid
   readability.
6. Please define EIP (extrinsic incubation period) at first use.
7. A brief acknowledgement that interventions (ITNs/IRS) are not explicitly
   modelled would be helpful, given their role over 2010–2024.
8. The figures are clear and the colour scheme appears colour-blind friendly;
   please confirm all figures are called out in order.

---

## Summary

This is a careful, transparent, and reproducible piece of work with a genuinely
useful conceptual contribution. The main thing I would ask is that the
simulation-based nature of the forecasting comparison be signposted even more
clearly, and that a few modest robustness checks and clarifications be added. None
of this changes the substance of the study, and I look forward to seeing a revised
version. Well done to the authors.
