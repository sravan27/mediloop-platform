/**
 * Frontend PR 2 + PR 6 — pharmacy preparation page.
 *
 * Hosts the full preparation workflow for one inbox row:
 *
 *   inbox.status === "accepted"   → "Start preparation" CTA
 *   inbox.status === "preparing"  → preparation snapshot + assemble
 *                                    basket form. If an order is
 *                                    already assembled, also expose
 *                                    "Request payment". Once locked,
 *                                    show the slim payment-session
 *                                    status (no Stripe URL).
 *   inbox.status === "ready"      → read-only snapshot (kept from
 *                                    PR 2). PR 6 doesn't add
 *                                    actions here.
 *
 * UI principle: one primary action at a time. The page hides
 * downstream actions until the upstream state is reached, so the
 * pharmacist never sees both "Save basket" and "Request payment"
 * competing for attention.
 *
 * Hard rules respected by this page:
 *   - no package-sealing / delivery / QR controls or copy
 *   - no "Mark as paid" CTA
 *   - the Stripe checkout URL is never rendered to the pharmacist
 *   - medication details stay inside this pharmacy prescription
 *     context (we only show them within the preparation card)
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

import { toast } from "sonner";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { AvailabilityBadge } from "@/components/prescriptions/AvailabilityBadge";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { PharmacyInboxStatusBadge } from "@/components/prescriptions/PharmacyInboxStatusBadge";
import { AssembleBasketForm } from "@/components/prescriptions/AssembleBasketForm";
import { RequestPaymentModal } from "@/components/prescriptions/RequestPaymentModal";
import {
  itemNeedsShortageNotify,
  ShortageNotifyModal,
} from "@/components/prescriptions/ShortageNotifyModal";
import {
  assemblePharmacyOrder,
  getPharmacyAssembledOrder,
  getPharmacyInboxRow,
  getPreparationSnapshot,
  lockOrderForPayment,
  startPharmacyPreparation,
  type ApiAssembledOrderSummary,
  type ApiPaymentSessionSummary,
  type ApiPharmacyInboxItem,
  type ApiPharmacyShortageNotification,
  type ApiPreparationItemAvailability,
  type ApiPreparationSummary,
  type AssembleOrderInput,
  type InboxDetailResponse,
} from "@/services/pharmacyApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import { SecuredPrescriptionPharmacyPanel } from "@/components/prescriptions/SecuredPrescriptionPharmacyPanel";
import { PrescriptionUploadTrustPharmacyPanel } from "@/components/prescriptions/PrescriptionUploadTrustPharmacyPanel";
import { PharmacyOrderKindBadge } from "@/components/prescriptions/PharmacyOrderKindBadge";
import { PharmacyStockMatchLabel } from "@/components/prescriptions/PharmacyStockMatchLabel";
import { PharmacyBatchExpiryWarning } from "@/components/prescriptions/PharmacyBatchExpiryWarning";
import { PharmacyNextActionCard } from "@/components/prescriptions/PharmacyNextActionCard";
import {
  formatPharmacyPatientReference,
  formatPrescriberReference,
  pharmacyPreparationNextAction,
} from "@/lib/pharmacy/pharmacyQueueDisplay";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function PreparationPageInner() {
  const { inboxId } = useParams<{ inboxId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // -- 1) Always load the inbox row so we know the current status.
  //    Bypassing this and going straight to the preparation snapshot
  //    means we can't show the "Start preparation" CTA when status is
  //    still "accepted".
  const inboxQuery = useQuery({
    queryKey: ["pharmacy", "inbox-row", inboxId],
    queryFn: () => getPharmacyInboxRow(inboxId!),
    enabled: Boolean(inboxId),
    retry: false,
  });

  const inbox = inboxQuery.data?.inbox ?? null;
  const status = inbox?.status ?? null;
  const isPreparing = status === "preparing" || status === "ready";
  const isAccepted = status === "accepted";
  const isReceived = status === "received";

  // -- 2) Conditionally load preparation snapshot once preparing.
  const prepQuery = useQuery<ApiPreparationSummary>({
    queryKey: ["pharmacy", "preparation", inboxId],
    queryFn: () => getPreparationSnapshot(inboxId!),
    enabled: Boolean(inboxId) && isPreparing,
    retry: false,
  });

  // -- 3) Conditionally load any existing assembled draft order so
  //    the form can hydrate from previously-saved decisions.
  const orderQuery = useQuery<ApiAssembledOrderSummary | null>({
    queryKey: ["pharmacy", "order", inboxId],
    queryFn: () => getPharmacyAssembledOrder(inboxId!),
    enabled: Boolean(inboxId) && isPreparing,
    retry: false,
  });

  // -- 4) Local state for write actions
  const [starting, setStarting] = React.useState(false);
  const [assembling, setAssembling] = React.useState(false);
  const [assembleError, setAssembleError] = React.useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [requestingPayment, setRequestingPayment] = React.useState(false);
  const [paymentError, setPaymentError] = React.useState<string | null>(null);
  const [paymentSession, setPaymentSession] = React.useState<
    ApiPaymentSessionSummary | null
  >(null);

  const refetchAll = React.useCallback(() => {
    void inboxQuery.refetch();
    void prepQuery.refetch();
    void orderQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: ["pharmacy", "inbox"] });
  }, [inboxQuery, prepQuery, orderQuery, queryClient]);

  async function handleStartPreparation() {
    if (!inboxId) return;
    setStarting(true);
    try {
      const snapshot = await startPharmacyPreparation(inboxId);
      // Optimistically seed the cache so the page re-renders
      // immediately without waiting for the GET round-trip.
      queryClient.setQueryData(
        ["pharmacy", "preparation", inboxId],
        snapshot,
      );
      queryClient.setQueryData(
        ["pharmacy", "inbox-row", inboxId],
        { inbox: snapshot.inbox },
      );
      toast.success("Preparation started");
      refetchAll();
    } catch (err) {
      toast.error(
        err instanceof PrescriptionsApiError
          ? pageErrorMessage(err) ?? "Could not start preparation."
          : "Could not start preparation.",
      );
    } finally {
      setStarting(false);
    }
  }

  async function handleAssemble(input: AssembleOrderInput) {
    if (!inboxId) return;
    setAssembling(true);
    setAssembleError(null);
    try {
      const summary = await assemblePharmacyOrder(inboxId, input);
      queryClient.setQueryData(["pharmacy", "order", inboxId], summary);
      toast.success("Basket saved");
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        setAssembleError(
          pageErrorMessage(err) ?? "Could not save the basket.",
        );
      } else {
        setAssembleError("Could not save the basket.");
      }
    } finally {
      setAssembling(false);
    }
  }

  async function handleRequestPayment() {
    if (!inboxId) return;
    setRequestingPayment(true);
    setPaymentError(null);
    try {
      const session = await lockOrderForPayment(inboxId);
      setPaymentSession(session);
      setPaymentOpen(false);
      toast.success("Payment requested — patient notification queued");
      refetchAll();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        setPaymentError(
          pageErrorMessage(err) ?? "Could not request payment.",
        );
      } else {
        setPaymentError("Could not request payment.");
      }
    } finally {
      setRequestingPayment(false);
    }
  }

  if (!inboxId) return null;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/pharmacy/prescriptions")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to inbox
          </Button>
        </div>

        {inboxQuery.isLoading
          ? <LoadingPanel label="Loading inbox row…" />
          : inboxQuery.isError
          ? (
            <ErrorPanel
              error={inboxQuery.error}
              onRetry={() => inboxQuery.refetch()}
            />
          )
          : !inbox
          ? (
            <EmptyState
              title="Inbox row not found"
              description="This pharmacy inbox item could not be found in the current workspace."
            />
          )
          : (
            <PreparationBody
              inboxId={inboxId}
              inbox={inbox}
              inboxDetail={inboxQuery.data ?? null}
              isPreparing={isPreparing}
              isAccepted={isAccepted}
              isReceived={isReceived}
              prepQuery={prepQuery}
              orderQuery={orderQuery}
              paymentSession={paymentSession}
              starting={starting}
              assembling={assembling}
              assembleError={assembleError}
              onStartPreparation={() => void handleStartPreparation()}
              onAssemble={handleAssemble}
              onOpenRequestPayment={() => {
                setPaymentError(null);
                setPaymentOpen(true);
              }}
            />
          )}

        <RequestPaymentModal
          open={paymentOpen}
          submitting={requestingPayment}
          errorMessage={paymentError}
          patientDueAmount={orderQuery.data?.order.patientDueAmount ?? null}
          currencyCode={orderQuery.data?.order.currencyCode ?? null}
          onClose={() => {
            if (!requestingPayment) {
              setPaymentOpen(false);
              setPaymentError(null);
            }
          }}
          onConfirm={handleRequestPayment}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Workflow body — split out to keep PreparationPageInner readable.
// ---------------------------------------------------------------------------

function PreparationBody(props: {
  inboxId: string;
  inbox: ApiPharmacyInboxItem;
  inboxDetail: InboxDetailResponse | null;
  isPreparing: boolean;
  isAccepted: boolean;
  isReceived: boolean;
  prepQuery: ReturnType<typeof useQuery<ApiPreparationSummary>>;
  orderQuery: ReturnType<typeof useQuery<ApiAssembledOrderSummary | null>>;
  paymentSession: ApiPaymentSessionSummary | null;
  starting: boolean;
  assembling: boolean;
  assembleError: string | null;
  onStartPreparation: () => void;
  onAssemble: (input: AssembleOrderInput) => Promise<void>;
  onOpenRequestPayment: () => void;
}) {
  const {
    inboxId,
    inbox,
    inboxDetail,
    isPreparing,
    isAccepted,
    isReceived,
    prepQuery,
    orderQuery,
    paymentSession,
    starting,
    assembling,
    assembleError,
    onStartPreparation,
    onAssemble,
    onOpenRequestPayment,
  } = props;

  const [notifyItem, setNotifyItem] = React.useState<
    ApiPreparationItemAvailability | null
  >(null);
  const [notifyOpen, setNotifyOpen] = React.useState(false);
  const [sentNotifications, setSentNotifications] = React.useState<
    ApiPharmacyShortageNotification[]
  >([]);

  const patientDisplayName = inboxDetail?.prescription?.patientDisplayName ?? null;

  // -- Received → review prescription + upload trust before accept/reject.
  if (isReceived) {
    const prescription = inboxDetail?.prescription;
    const items = inboxDetail?.items ?? [];
    return (
      <>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <PharmacyOrderKindBadge refillRequestId={inbox.refillRequestId} />
                  <PharmacyInboxStatusBadge status={inbox.status} />
                </div>
                <CardTitle className="text-xl">Review prescription</CardTitle>
                <p className="text-sm font-medium">
                  {formatPharmacyPatientReference(
                    inbox.patientId,
                    patientDisplayName,
                  )}
                </p>
                {formatPrescriberReference({
                  displayName: prescription?.prescriberDisplayName,
                  professionalTitle: prescription?.prescriberProfessionalTitle,
                }) ? (
                  <p className="text-sm text-muted-foreground">
                    Prescriber:{" "}
                    {formatPrescriberReference({
                      displayName: prescription?.prescriberDisplayName,
                      professionalTitle: prescription?.prescriberProfessionalTitle,
                    })}
                  </p>
                ) : null}
                {prescription?.clinicalContext ? (
                  <p className="text-sm text-muted-foreground">
                    {prescription.clinicalContext}
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Return to the inbox to accept or reject after review.
                </p>
              </div>
            </div>
          </CardHeader>
        </Card>
        <PrescriptionUploadTrustPharmacyPanel inboxId={inboxId} />
        <SecuredPrescriptionPharmacyPanel
          prescriptionId={inbox.prescriptionId}
          prescriptionSecurityLevel={prescription?.prescriptionSecurityLevel}
        />
        {items.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Prescribed items</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Medication</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Instructions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">
                        {item.medicationName}
                      </TableCell>
                      <TableCell>
                        {item.prescribedQuantity}
                        {item.unit ? ` ${item.unit}` : ""}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.instructions ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}
      </>
    );
  }

  // -- Accept → Start preparation
  if (isAccepted) {
    return (
      <>
        <PharmacyNextActionCard
          action={pharmacyPreparationNextAction({
            inboxStatus: inbox.status,
            overallStatus: "needs_attention",
            hasOrder: false,
            orderLocked: false,
          })}
        />
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <PharmacyOrderKindBadge
                    refillRequestId={inbox.refillRequestId}
                  />
                  <PharmacyInboxStatusBadge status={inbox.status} />
                </div>
                <CardTitle className="text-xl">
                  Ready to start preparation
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {formatPharmacyPatientReference(
                    inbox.patientId,
                    patientDisplayName,
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  Move this order into preparation to load stock
                  availability and begin basket assembly.
                </p>
              </div>
            </div>
          </CardHeader>
        <CardContent>
          <Button
            onClick={onStartPreparation}
            disabled={starting}
            data-testid="start-preparation-confirm"
          >
            {starting ? "Starting…" : "Start preparation"}
          </Button>
        </CardContent>
      </Card>
      </>
    );
  }

  // -- Outside the preparing window (still received, or already
  //    dispensed / cancelled / rejected) → friendly empty-state.
  if (!isPreparing) {
    return (
      <EmptyState
        title="Preparation isn't available"
        description={`Inbox status "${inbox.status}" does not allow preparation actions. Please reload or use the inbox view.`}
      />
    );
  }

  // -- preparing / ready: render snapshot + assemble + lock.
  if (prepQuery.isLoading) {
    return <LoadingPanel label="Loading preparation snapshot…" />;
  }
  if (prepQuery.isError) {
    return (
      <ErrorPanel
        error={prepQuery.error}
        onRetry={() => prepQuery.refetch()}
      />
    );
  }
  if (!prepQuery.data) return null;

  const order = orderQuery.data ?? null;
  const orderStatus = order?.order.status ?? null;
  const isOrderLocked = orderStatus === "awaiting_payment" ||
    orderStatus === "paid" ||
    (order?.order.lockedForPaymentAt != null);

  const nextAction = pharmacyPreparationNextAction({
    inboxStatus: prepQuery.data.inbox.status,
    overallStatus: prepQuery.data.overallStatus,
    hasOrder: Boolean(order),
    orderLocked: isOrderLocked,
  });

  return (
    <>
      <PharmacyNextActionCard action={nextAction} />
      <SecuredPrescriptionPharmacyPanel
        prescriptionId={prepQuery.data.prescription.id}
        prescriptionSecurityLevel={
          prepQuery.data.prescription.prescriptionSecurityLevel
        }
        securedRefill={prepQuery.data.securedRefill ?? null}
      />
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <PharmacyOrderKindBadge
                  refillRequestId={prepQuery.data.inbox.refillRequestId}
                />
                <PharmacyInboxStatusBadge status={prepQuery.data.inbox.status} />
              </div>
              <CardTitle className="text-xl">Preparation snapshot</CardTitle>
              <p className="text-sm text-muted-foreground">
                Started {formatDate(prepQuery.data.preparationStartedAt)}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatPharmacyPatientReference(
                  prepQuery.data.prescription.patientId,
                  patientDisplayName,
                )}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Overall status
              </dt>
              <dd className="text-sm font-medium capitalize">
                {prepQuery.data.overallStatus.replace(/_/g, " ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Prescription type
              </dt>
              <dd className="text-sm font-medium capitalize">
                {prepQuery.data.prescription.prescriptionType.replace(
                  /_/g,
                  " ",
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Prescriber type
              </dt>
              <dd className="text-sm font-medium capitalize">
                {prepQuery.data.prescription.prescriberType}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Security level
              </dt>
              <dd className="text-sm font-medium capitalize">
                {prepQuery.data.prescription.prescriptionSecurityLevel?.replace(
                  /_/g,
                  " ",
                ) ?? "Standard"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Items</CardTitle>
          <p className="text-sm text-muted-foreground">
            Availability reflects your pharmacy&apos;s live stock (on-hand
            quantities and pending supplier orders). It updates each time you
            open this screen.
          </p>
        </CardHeader>
        <CardContent>
          {prepQuery.data.items.length === 0
            ? (
              <EmptyState
                title="No items on this prescription"
                description="The snapshot returned no line items — this typically only happens for malformed test data."
              />
            )
            : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Medication</TableHead>
                    <TableHead>Posology</TableHead>
                    <TableHead>Prescribed</TableHead>
                    <TableHead>Stock match</TableHead>
                    <TableHead>Availability</TableHead>
                    <TableHead>Restock</TableHead>
                    <TableHead>Patient</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {prepQuery.data.items.map(
                    (item: ApiPreparationItemAvailability) => (
                      <TableRow
                        key={item.prescriptionItemId}
                        data-item-id={item.prescriptionItemId}
                      >
                        <TableCell>
                          <div className="font-medium">
                            {item.medicationName}
                          </div>
                          <div className="text-xs font-mono text-muted-foreground">
                            {item.medicationCodeSystem}: {item.medicationCode}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs align-top text-sm text-muted-foreground">
                          {item.dosageSummary ?? "—"}
                        </TableCell>
                        <TableCell className="align-top text-sm">
                          {item.prescribedQuantity}
                        </TableCell>
                        <TableCell className="align-top">
                          <PharmacyStockMatchLabel
                            source={item.stockMatchSource}
                          />
                          {item.batchExpired && item.exactStock?.expiryDate
                            ? (
                              <PharmacyBatchExpiryWarning
                                expiryDate={item.exactStock.expiryDate}
                              />
                            )
                            : null}
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex flex-wrap gap-1">
                            <AvailabilityBadge tag={item.primaryTag} />
                            {item.tags
                              .filter((t) => t !== item.primaryTag)
                              .map((t) => (
                                <AvailabilityBadge key={t} tag={t} />
                              ))}
                          </div>
                          {item.exactStock
                            ? (
                              <div className="mt-1 text-xs text-muted-foreground">
                                On hand: {item.exactStock.quantityAvailable}
                              </div>
                            )
                            : null}
                        </TableCell>
                        <TableCell className="align-top text-xs text-muted-foreground">
                          {item.expectedRestockDate
                            ? formatDate(item.expectedRestockDate)
                            : "—"}
                        </TableCell>
                        <TableCell className="align-top">
                          {itemNeedsShortageNotify(item) && !isOrderLocked
                            ? (
                              <Button
                                size="sm"
                                variant="outline"
                                data-testid={`notify-patient-${item.prescriptionItemId}`}
                                onClick={() => {
                                  setNotifyItem(item);
                                  setNotifyOpen(true);
                                }}
                              >
                                Notify patient
                              </Button>
                            )
                            : (
                              <span className="text-xs text-muted-foreground">
                                —
                              </span>
                            )}
                        </TableCell>
                      </TableRow>
                    ),
                  )}
                </TableBody>
              </Table>
            )}
        </CardContent>
      </Card>

      {/* Assembly form. Hidden once the order is locked for payment
          so we don't tempt the pharmacist to "fix" a charged basket. */}
      {!isOrderLocked && prepQuery.data.items.length > 0
        ? (
          <AssembleBasketForm
            items={prepQuery.data.items}
            existingOrder={order}
            submitting={assembling}
            pageError={assembleError}
            onSubmit={onAssemble}
          />
        )
        : null}

      {/* Request payment (only after a basket is saved and before lock).
          The locked state below replaces this card.

          Note: the actual Stripe checkout URL is intentionally absent
          from this UI — the patient receives it via their own flow,
          and the pharmacist only sees that a session was created. */}
      {order && !isOrderLocked
        ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Request payment</CardTitle>
              <p className="text-sm text-muted-foreground">
                Once you've saved the basket above, request payment to
                lock the order and open a secure payment link for the
                patient.
              </p>
            </CardHeader>
            <CardContent>
              <Button
                onClick={onOpenRequestPayment}
                data-testid="open-request-payment"
              >
                Request payment
              </Button>
            </CardContent>
          </Card>
        )
        : null}

      {isOrderLocked
        ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Payment session</CardTitle>
              <p className="text-sm text-muted-foreground">
                The basket is locked and a secure Stripe checkout session was
                created. The patient is notified asynchronously (in-app alert
                and email when configured). This page does not show the checkout
                URL — the patient opens it from their notification or order
                status, and Stripe confirms the final payment.
              </p>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    Order status
                  </dt>
                  <dd
                    className="text-sm font-medium"
                    data-testid="locked-order-status"
                  >
                    {orderStatus ?? "—"}
                  </dd>
                </div>
                {paymentSession
                  ? (
                    <>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                          Session status
                        </dt>
                        <dd
                          className="text-sm font-medium"
                          data-testid="payment-session-status"
                        >
                          {paymentSession.status}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                          Provider
                        </dt>
                        <dd className="text-sm font-medium capitalize">
                          {paymentSession.provider}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                          Expires
                        </dt>
                        <dd className="text-sm font-medium">
                          {formatDate(paymentSession.expiresAt)}
                        </dd>
                      </div>
                    </>
                  )
                  : null}
              </dl>
            </CardContent>
          </Card>
        )
        : null}

      {sentNotifications.length > 0 ? (
        <Card data-testid="shortage-notifications-sent">
          <CardHeader>
            <CardTitle className="text-lg">Patient notifications sent</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {sentNotifications.map((n) => (
              <p key={n.id}>
                Notification sent ({n.reason.replace(/_/g, " ")}) — status{" "}
                {n.status}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <ShortageNotifyModal
        open={notifyOpen}
        inboxId={inbox.id}
        item={notifyItem}
        pharmacyOrderId={order?.order.id ?? null}
        onClose={() => {
          setNotifyOpen(false);
          setNotifyItem(null);
        }}
        onSent={(notification) => {
          setSentNotifications((prev) => [notification, ...prev]);
        }}
      />
    </>
  );
}

const PharmacyPreparationPage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <PreparationPageInner />
  </ProtectedRoute>
);

export default PharmacyPreparationPage;
