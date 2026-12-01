# Comments to the Author

**Manuscript:** *Climate-Driven Transmission Dynamics and Forecasting of Malaria
in South-West Nigeria* (Methods and Results)

**Recommendation:** Major revision.

The study is clearly written, methodologically transparent, and fully
reproducible from open data — strengths that are unfortunately rare and that I
commend. The separation of climatic suitability from residual transmission
intensity (Ekiti vs. Oyo) is a genuinely useful idea, and the authors are
commendably candid about the study's central limitation. However, two issues —
the use of a model-generated forecasting target and an exactly-determined
calibration — currently prevent the headline claims from being treated as
empirical findings. My major concerns are below, ordered by importance.

---

## Major comments

**1. The forecasting comparison is evaluated against a model-generated target
(circularity).** The forecasters in §3.4 (Tables 4–5) are scored against the
mechanistic model's *own* hindcast, not against observed malaria. Three
consequences follow. (a) The "mechanistic-climatology" forecaster is, by
construction, the seasonal component of the very series being predicted, so its
skill is partly definitional. (b) The target is near-deterministic, so the
reported errors are *model-approximation* errors, not forecast errors against a
noisy real process; this is why the Diebold–Mariano statistics are implausibly
large (e.g., *DM* = −16.91). (c) No conclusion about *real-world* forecast skill
can be drawn. The authors disclose this, which I appreciate, but disclosure does
not make the section an empirical result. **Please either** (i) obtain routine
case data (DHIS2/NMEP) and re-run the comparison, or (ii) reframe the entire
forecasting section explicitly as an observing-system simulation experiment
(OSSE), remove all language that reads as empirical skill, and move it to a
"proof-of-concept / methods" framing. As it stands, the forecasting results
should not be presented as findings about malaria in South-West Nigeria.

**2. The calibration is exactly determined and is not validated.** A single free
parameter (m₀) is fitted to a single target (state PfPR), so the near-zero
residuals in Table 3 are guaranteed by construction and are not evidence of model
adequacy. Relatedly, the reported association between m₀ and PfPR (*r* = .93) is
in part mechanical, since m₀ is the knob that sets prevalence. There is currently
**no out-of-sample or independent validation** of the transmission model. Please
calibrate to, or validate against, an *independent* quantity — e.g., the MAP
survey observations, an age-disaggregated prevalence source, or (ideally) a
multi-year PfPR series with hold-out years — and report the out-of-sample fit.

**3. The "perfect-climate" assumption inflates apparent skill.** Treating rainfall
and temperature as known over the 1–6 month horizon removes what is usually the
dominant source of operational forecast error. The reported skill is therefore an
upper bound unlikely to be realised in practice. Please add at least one
realistic scenario (e.g., climatological or persistence-based climate over the
horizon) and report skill under it, or temper the claims accordingly.

**4. The PfPR₂₋₁₀ → all-age conversion uses a constant (0.83).** Smith et al.
(2007), cited here, describe a *prevalence-dependent* relationship, not a fixed
factor. Because the states span a wide prevalence range (.21–.57), a constant
introduces a systematically varying error into the calibration target that is
correlated with the very gradient under study. Please apply the actual
age-standardisation relationship and quantify the sensitivity of m₀ to it.

**5. The transmission model may be structurally misspecified for a holoendemic
setting.** The authors report having to retune ω and γ so the SEIRS model could
even reach the observed prevalence range — this is itself a signal that a simple
SEIRS without superinfection, acquired immunity by age, or heterogeneous biting
is a poor structural match for PfPR ≈ 0.5 populations. In addition, several
thermal responses (EIP rate, mosquito mortality) are described as
"literature-form approximations" without a specific source, unlike the biting
rate (Mordecai et al., 2013). Please justify the compartmental structure for a
high-transmission setting (or cite precedent), and source or sensitivity-test the
thermal parameters.

**6. The simulated seasonality should be checked against known phenology.** The
model places the prevalence **peak in December and trough in April in all six
states** (§3.3). In much of South-West Nigeria, clinical malaria tends to rise
through and after the rains (roughly mid-year to late in the year), and a uniform
December peak across six climatically distinct states looks like it may be driven
by the model's fixed lag structure rather than by data. Please validate the
simulated seasonal timing against an external source (routine case seasonality,
published entomological inoculation rate series, or literature) before
interpreting the timing as a result; if it cannot be validated, present it as a
model property, not a finding.

**7. The Diebold–Mariano inference overstates significance.** Loss differentials
come from overlapping expanding-window forecasts and are pooled across six states
as if independent, inflating the effective sample size; combined with a
near-deterministic target, this yields uniformly *p* < .001. Newey–West only
partially addresses the serial dependence. Please use a dependence-robust
procedure (e.g., block bootstrap, or a per-state test combined by meta-analysis)
and report per-state results rather than a pooled statistic; and reconsider
whether DM is meaningful at all for a deterministic target (comment 1).

**8. No parameter or predictive uncertainty is propagated.** Calibration is a
point estimate; the MAP credible intervals are displayed (Table 2) but not
carried through to the prevalence hindcast or the forecasts. A Q1 submission in
this area would be expected to provide at least interval estimates (e.g., Bayesian
calibration, or Monte Carlo over the MAP CrI and parameter ranges).

---

## Minor comments

1. **Spatial sample size.** With only six states, the m₀–PfPR correlation
   (Pearson and Spearman, *n* = 6) is low-powered; the Spearman *p* = .042 is
   fragile. Please down-weight these inferential claims or expand the spatial
   sample.
2. **Hand-tuned constants.** k_half = 60 mm, ω = 1/40 d⁻¹, and the 0.83 factor
   appear chosen to produce a workable prevalence range. Please state explicitly
   how each was set and show sensitivity.
3. **Temperature SD (Table 2)** is computed over all state-months, conflating
   seasonal and interannual variation; report them separately or clarify.
4. **Reference accuracy.** The reference list is self-flagged as unverified. The
   WHO entry cites the GHO API rather than the *World Malaria Report*; please
   reconcile. Verify all volume/page details.
5. **Units/precision.** RMSE is reported in prevalence units to four decimals;
   percentage points (e.g., 1.13 pp) would aid readability.
6. **Define EIP** (extrinsic incubation period) at first use.
7. **m₀ interpretation.** The manuscript rightly calls m₀ "effective," but then
   compares its magnitude across states; please note that cross-state magnitude
   comparisons are only interpretable to the extent the shared parameters hold.
8. **Interventions absent.** ITN/LLIN coverage, IRS, and chemoprevention are not
   in the model despite being first-order drivers of the 2010–2024 trend; at
   least acknowledge the omission's effect on both calibration and attribution.
9. **Figures.** Ensure all figures are called out in order and that captions are
   self-contained; confirm colour choices are colour-blind safe (they appear to
   be).

---

## Summary

The engineering and transparency are strong, and the climate-suitability-vs-
intensity framing is worth publishing. But the paper's two headline results —
the calibration fit and the forecasting comparison — are, as presented, a
tautology and a simulation experiment, respectively, rather than empirical
findings. The most direct path to a publishable paper is to (a) incorporate
observed routine case data for both calibration validation and the forecasting
evaluation, and (b) soften or reframe every claim that currently implies
empirical real-world skill. If observed case data cannot be obtained, the authors
should reposition the manuscript honestly as a reproducible *modelling framework
and simulation study*, in which case comments 1, 2, 3 and 7 become reframing
rather than new-analysis requests.
