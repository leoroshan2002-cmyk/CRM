import { useMemo, useState } from "react";
import { ArrowLeft, Eye, Plus, Save, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

const today = () => new Date().toISOString().slice(0, 10);
const makeItem = () => ({
  id: `${Date.now()}-${Math.random()}`,
  name: "",
  description: "",
  sku: "",
  specifications: "",
  imageUrl: "",
  quantity: 1,
  unit: "pcs",
  unitPrice: 0,
  discountType: "none",
  discountValue: 0,
  taxPercentage: 18,
});

const TEMPLATE_CONFIG = {
  standard: {
    title: "Create Standard Proposal",
    subtitle: "IT services and project quotation",
    theme: "blue",
    itemLabel: "Service / Deliverable",
  },
  product: {
    title: "Create Product Quotation",
    subtitle: "Product sales and supply quotation",
    theme: "violet",
    itemLabel: "Product / Item",
  },
  maintenance: {
    title: "Create Maintenance Contract",
    subtitle: "Annual maintenance and IT support quotation",
    theme: "emerald",
    itemLabel: "Service / Plan",
  },
};

const currency = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
}).format(Number(value || 0));

const lineAmount = (item) => {
  const base = Number(item.quantity || 0) * Number(item.unitPrice || 0);
  const discount = item.discountType === "percent"
    ? base * Number(item.discountValue || 0) / 100
    : Number(item.discountValue || 0);
  const taxable = Math.max(base - discount, 0);
  return taxable + taxable * Number(item.taxPercentage || 0) / 100;
};

function Field({ label, value, onChange, type = "text", placeholder = "", ...props }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        {...props}
      />
    </label>
  );
}

function TextField({ label, value, onChange, rows = 3, placeholder = "" }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <textarea
        rows={rows}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      />
    </label>
  );
}

export default function QuotationTemplatePage({ templateType, clients = [], onBack, onSave }) {
  const config = TEMPLATE_CONFIG[templateType] || TEMPLATE_CONFIG.standard;
  const [saving, setSaving] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [form, setForm] = useState(() => ({
    companyName: "Pearls IT Hub",
    companyEmail: "info@pearlsithub.com",
    companyPhone: "",
    customerName: "",
    customerCompany: "",
    email: "",
    phone: "",
    billingAddress: "",
    quotationNumber: `QT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    quotationDate: today(),
    validUntil: "",
    paymentTerms: "50% Advance",
    paymentMethod: "Bank Transfer",
    termsAndConditions: "Payment is due within 15 days; all goods remain the property of the supplier until paid in full.",
    notes: "",
    items: [makeItem()],
    // Standard proposal fields
    projectTitle: "",
    projectOverview: "",
    scopeOfWork: "",
    deliverables: "",
    projectTimeline: "",
    // Product quote fields
    deliveryCharges: 0,
    shippingAddress: "",
    deliveryTerms: "",
    // Maintenance contract fields
    contractNumber: `AMC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    contractStartDate: "",
    contractEndDate: "",
    supportAvailability: "Monday - Friday (9:00 AM - 6:00 PM)",
    responseTime: "Within 2 Hours",
    resolutionTime: "Within 24 Hours",
    maintenanceSchedule: "Quarterly",
    servicesIncluded: "Technical support\nSoftware updates\nSystem maintenance\nBackup verification",
    exclusions: "Hardware replacement and major upgrades",
    renewalTerms: "Renewable on mutual agreement",
    recurringFrequency: "Annual",
  }));

  const update = (field, value) => setForm((previous) => ({ ...previous, [field]: value }));
  const updateItem = (index, field, value) => setForm((previous) => ({
    ...previous,
    items: previous.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
  }));
  const addItem = () => update("items", [...form.items, makeItem()]);
  const removeItem = (index) => update("items", form.items.length > 1
    ? form.items.filter((_, itemIndex) => itemIndex !== index)
    : [makeItem()]);

  const validItems = useMemo(() => form.items.filter((item) => String(item.name || "").trim()), [form.items]);
  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    validItems.forEach((item) => {
      const base = Number(item.quantity || 0) * Number(item.unitPrice || 0);
      const discountAmount = item.discountType === "percent"
        ? base * Number(item.discountValue || 0) / 100
        : Number(item.discountValue || 0);
      const discounted = Math.max(base - discountAmount, 0);
      subtotal += discounted;
      discount += Math.min(discountAmount, base);
      tax += discounted * Number(item.taxPercentage || 0) / 100;
    });
    const extra = templateType === "product" ? Number(form.deliveryCharges || 0) : 0;
    return { subtotal, discount, tax, extra, grandTotal: subtotal + tax + extra };
  }, [validItems, form.deliveryCharges, templateType]);

  const chooseClient = (clientId) => {
    setSelectedClientId(clientId);
    const client = clients.find((entry) => String(entry._id) === String(clientId));
    if (!client) return;
    setForm((previous) => ({
      ...previous,
      customerName: client.projectName || client.companyName || previous.customerName,
      customerCompany: client.companyName || previous.customerCompany,
      email: client.email || previous.email,
      phone: client.contactNumber || previous.phone,
      billingAddress: client.headquarters || previous.billingAddress,
    }));
  };

  const makePayload = () => {
    const normalizedItems = validItems.map((item) => {
      let description = String(item.description || "").trim();
      if (templateType === "product") {
        const productDetails = [
          item.sku ? `SKU: ${item.sku}` : "",
          item.specifications ? `Specifications: ${item.specifications}` : "",
          item.imageUrl ? `Product image: ${item.imageUrl}` : "",
        ].filter(Boolean).join("\n");
        description = [description, productDetails].filter(Boolean).join("\n");
      }
      return {
        name: String(item.name).trim(),
        description,
        quantity: Number(item.quantity || 0),
        unit: item.unit || "pcs",
        unitPrice: Number(item.unitPrice || 0),
        discountType: item.discountType || "none",
        discountValue: Number(item.discountValue || 0),
        taxPercentage: Number(item.taxPercentage || 0),
        lineTotal: lineAmount(item),
      };
    });

    let templateDetails = {};
    let detailsForNotes = "";
    if (templateType === "standard") {
      templateDetails = {
        projectTitle: form.projectTitle,
        projectOverview: form.projectOverview,
        scopeOfWork: form.scopeOfWork,
        deliverables: form.deliverables,
        projectTimeline: form.projectTimeline,
      };
      detailsForNotes = `PROJECT TITLE: ${form.projectTitle}\nPROJECT OVERVIEW: ${form.projectOverview}\nSCOPE OF WORK: ${form.scopeOfWork}\nDELIVERABLES: ${form.deliverables}\nPROJECT TIMELINE: ${form.projectTimeline}`;
    } else if (templateType === "product") {
      templateDetails = {
        shippingAddress: form.shippingAddress,
        deliveryTerms: form.deliveryTerms,
        deliveryCharges: Number(form.deliveryCharges || 0),
      };
      detailsForNotes = `SHIPPING ADDRESS: ${form.shippingAddress}\nDELIVERY TERMS: ${form.deliveryTerms}`;
    } else {
      templateDetails = {
        contractNumber: form.contractNumber,
        contractStartDate: form.contractStartDate,
        contractEndDate: form.contractEndDate,
        supportAvailability: form.supportAvailability,
        responseTime: form.responseTime,
        resolutionTime: form.resolutionTime,
        maintenanceSchedule: form.maintenanceSchedule,
        servicesIncluded: form.servicesIncluded,
        exclusions: form.exclusions,
        renewalTerms: form.renewalTerms,
        recurringFrequency: form.recurringFrequency,
      };
      detailsForNotes = `CONTRACT NUMBER: ${form.contractNumber}\nCONTRACT PERIOD: ${form.contractStartDate} to ${form.contractEndDate}\nSUPPORT AVAILABILITY: ${form.supportAvailability}\nRESPONSE TIME: ${form.responseTime}\nRESOLUTION TIME: ${form.resolutionTime}\nMAINTENANCE SCHEDULE: ${form.maintenanceSchedule}\nSERVICES INCLUDED: ${form.servicesIncluded}\nEXCLUSIONS: ${form.exclusions}\nRENEWAL TERMS: ${form.renewalTerms}\nBILLING FREQUENCY: ${form.recurringFrequency}`;
    }

    const days = templateType === "maintenance" && form.contractStartDate && form.contractEndDate
      ? Math.max(Math.floor((new Date(`${form.contractEndDate}T00:00:00`) - new Date(`${form.contractStartDate}T00:00:00`)) / 86400000) + 1, 1)
      : 0;
    const duration = templateType === "maintenance" ? {
      type: "custom",
      name: "Maintenance Contract",
      startDate: form.contractStartDate,
      endDate: form.contractEndDate,
      days,
    } : undefined;

    return {
      quotationNumber: form.quotationNumber,
      templateType,
      templateName: config.title.replace("Create ", ""),
      templateDetails,
      companyName: form.customerCompany,
      email: form.email,
      phone: form.phone,
      companyDetails: {
        companyName: form.companyName,
        email: form.companyEmail,
        phone: form.companyPhone,
      },
      customerName: form.customerName.trim(),
      client: selectedClientId || null,
      customerDetails: {
        customerName: form.customerName.trim(),
        companyName: form.customerCompany,
        email: form.email,
        phone: form.phone,
        billingAddress: form.billingAddress,
        shippingAddress: templateType === "product" ? form.shippingAddress : form.billingAddress,
      },
      quotationDate: form.quotationDate,
      validUntil: form.validUntil,
      currency: "INR",
      department: "Sales",
      status: "Draft",
      items: normalizedItems,
      duration,
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      additionalCharges: totals.extra,
      grandTotal: totals.grandTotal,
      paymentTerms: form.paymentTerms,
      paymentMethod: form.paymentMethod,
      termsAndConditions: form.termsAndConditions,
      notes: [`QUOTATION TEMPLATE: ${config.title.replace("Create ", "")}`, form.notes, detailsForNotes].filter(Boolean).join("\n\n"),
    };
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (!form.customerName.trim()) return toast.error("Please enter the customer name.");
    if (!form.quotationDate || !form.validUntil) return toast.error("Please select the quotation and valid-until dates.");
    if (form.validUntil < form.quotationDate) return toast.error("Valid-until date cannot be before quotation date.");
    if (validItems.length === 0) return toast.error("Please add at least one item.");
    if (templateType === "standard" && !form.projectTitle.trim()) return toast.error("Please enter the project title.");
    if (validItems.some((item) => Number(item.quantity) <= 0 || Number(item.unitPrice) < 0)) {
      return toast.error("Please check item quantity and unit price.");
    }
    if (templateType === "maintenance") {
      if (!form.contractStartDate || !form.contractEndDate) return toast.error("Please select the contract start and end dates.");
      if (form.contractEndDate < form.contractStartDate) return toast.error("Contract end date cannot be before the start date.");
    }

    setSaving(true);
    try {
      const saveResult = await onSave(makePayload());
      if (saveResult === false) {
        throw new Error("The quotation was not saved. Please check the error and try again.");
      }
    } catch (error) {
      console.error("Template quotation save failed:", error);
      toast.error(error?.message || "Unable to save quotation.");
    } finally {
      setSaving(false);
    }
  };

  const theme = templateType === "product"
    ? { bar: "bg-violet-600", soft: "bg-violet-50", border: "border-violet-200", text: "text-violet-700", button: "bg-violet-600 hover:bg-violet-700" }
    : templateType === "maintenance"
      ? { bar: "bg-emerald-600", soft: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", button: "bg-emerald-600 hover:bg-emerald-700" }
      : { bar: "bg-blue-600", soft: "bg-blue-50", border: "border-blue-200", text: "text-blue-700", button: "bg-blue-600 hover:bg-blue-700" };

  return (
    <div className="space-y-5">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border ${theme.border} bg-white p-5 shadow-sm`}>
        <div>
          <div className="flex items-center gap-2">
            <span className={`rounded-lg ${theme.soft} px-3 py-1 text-xs font-bold uppercase ${theme.text}`}>{config.title.replace("Create ", "")}</span>
            <span className="text-xs text-slate-500">Pearls IT Hub</span>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">{config.title}</h2>
          <p className="text-sm text-slate-500">{config.subtitle}</p>
        </div>
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Back to Quotations
        </button>
      </div>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Company Details</h3>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="font-bold text-slate-900">{form.companyName}</p>
            <Field label="Company email" type="email" value={form.companyEmail} onChange={(value) => update("companyEmail", value)} placeholder="Company email" />
            <Field label="Company phone" value={form.companyPhone} onChange={(value) => update("companyPhone", value)} placeholder="Company phone" />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Customer Details</h3>
          {clients.length > 0 && (
            <select value={selectedClientId} onChange={(event) => chooseClient(event.target.value)} className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
              <option value="">Select existing client (optional)</option>
              {clients.map((client) => <option key={client._id} value={client._id}>{client.projectName ? `${client.projectName} — ` : ""}{client.companyName || client.projectName}</option>)}
            </select>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Customer name *" value={form.customerName} onChange={(value) => update("customerName", value)} />
            <Field label="Customer company" value={form.customerCompany} onChange={(value) => update("customerCompany", value)} />
            <Field label="Email" type="email" value={form.email} onChange={(value) => update("email", value)} />
            <Field label="Phone" value={form.phone} onChange={(value) => update("phone", value)} />
          </div>
          <div className="mt-3"><TextField label="Billing address" value={form.billingAddress} onChange={(value) => update("billingAddress", value)} rows={2} /></div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Quotation Information</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Quotation number" value={form.quotationNumber} onChange={(value) => update("quotationNumber", value)} />
          <Field label="Quotation date *" type="date" value={form.quotationDate} onChange={(value) => update("quotationDate", value)} />
          <Field label="Valid until *" type="date" value={form.validUntil} onChange={(value) => update("validUntil", value)} />
        </div>
      </section>

      {templateType === "standard" && (
        <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-blue-700">Project Overview & Scope</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Project title *" value={form.projectTitle} onChange={(value) => update("projectTitle", value)} />
            <Field label="Project timeline" value={form.projectTimeline} onChange={(value) => update("projectTimeline", value)} placeholder="Example: 6 weeks" />
            <TextField label="Project overview" value={form.projectOverview} onChange={(value) => update("projectOverview", value)} />
            <TextField label="Scope of work" value={form.scopeOfWork} onChange={(value) => update("scopeOfWork", value)} />
            <div className="md:col-span-2"><TextField label="Deliverables" value={form.deliverables} onChange={(value) => update("deliverables", value)} /></div>
          </div>
        </section>
      )}

      {templateType === "product" && (
        <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><h3 className="text-sm font-bold uppercase tracking-wider text-violet-700">Product Details</h3><p className="text-xs text-slate-500">Add product images by providing an image URL.</p></div>
            <button type="button" onClick={addItem} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Add Product</button>
          </div>
          <div className="space-y-3">
            {form.items.map((item, index) => (
              <div key={item.id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-2 xl:grid-cols-4">
                <Field label="Product name *" value={item.name} onChange={(value) => updateItem(index, "name", value)} />
                <Field label="SKU" value={item.sku} onChange={(value) => updateItem(index, "sku", value)} />
                <Field label="Specifications" value={item.specifications} onChange={(value) => updateItem(index, "specifications", value)} />
                <Field label="Product image URL" value={item.imageUrl} onChange={(value) => updateItem(index, "imageUrl", value)} />
                <Field label="Description" value={item.description} onChange={(value) => updateItem(index, "description", value)} />
                <Field label="Quantity" type="number" min="1" value={item.quantity} onChange={(value) => updateItem(index, "quantity", Number(value))} />
                <Field label="Unit price (₹)" type="number" min="0" value={item.unitPrice} onChange={(value) => updateItem(index, "unitPrice", Number(value))} />
                <label className="block text-sm font-medium text-slate-700">
                  Discount
                  <div className="mt-1 flex gap-2">
                    <select value={item.discountType} onChange={(event) => updateItem(index, "discountType", event.target.value)} className="min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 font-normal">
                      <option value="none">None</option>
                      <option value="percent">%</option>
                      <option value="fixed">₹</option>
                    </select>
                    <input type="number" min="0" value={item.discountValue} onChange={(event) => updateItem(index, "discountValue", Number(event.target.value))} className="min-w-0 w-full rounded-lg border border-slate-200 px-2 py-2 font-normal" />
                  </div>
                </label>
                <Field label="GST %" type="number" min="0" value={item.taxPercentage} onChange={(value) => updateItem(index, "taxPercentage", Number(value))} />
                <div className="flex items-end justify-between gap-2 md:col-span-2 xl:col-span-4">
                  <div>
                    <p className="font-semibold text-slate-800">Amount: {currency(lineAmount(item))}</p>
                    {item.imageUrl && <img src={item.imageUrl} alt={item.name || "Product"} className="mt-2 h-16 w-20 rounded-lg border border-slate-200 bg-white object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                  </div>
                  <button type="button" onClick={() => removeItem(index)} className="rounded-lg border border-red-200 bg-white p-2 text-red-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Field label="Delivery charges (₹)" type="number" min="0" value={form.deliveryCharges} onChange={(value) => update("deliveryCharges", Number(value))} />
            <Field label="Delivery terms" value={form.deliveryTerms} onChange={(value) => update("deliveryTerms", value)} />
            <div className="md:col-span-2"><TextField label="Shipping address" value={form.shippingAddress} onChange={(value) => update("shippingAddress", value)} rows={2} /></div>
          </div>
        </section>
      )}

      {templateType === "maintenance" && (
        <>
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-emerald-700">Contract Details</h3>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Contract number" value={form.contractNumber} onChange={(value) => update("contractNumber", value)} />
              <Field label="Contract start date *" type="date" value={form.contractStartDate} onChange={(value) => update("contractStartDate", value)} />
              <Field label="Contract end date *" type="date" min={form.contractStartDate || undefined} value={form.contractEndDate} onChange={(value) => update("contractEndDate", value)} />
              <Field label="Support availability" value={form.supportAvailability} onChange={(value) => update("supportAvailability", value)} />
              <Field label="Response time" value={form.responseTime} onChange={(value) => update("responseTime", value)} />
              <Field label="Resolution time" value={form.resolutionTime} onChange={(value) => update("resolutionTime", value)} />
              <Field label="Maintenance schedule" value={form.maintenanceSchedule} onChange={(value) => update("maintenanceSchedule", value)} />
              <Field label="Billing frequency" value={form.recurringFrequency} onChange={(value) => update("recurringFrequency", value)} />
            </div>
          </section>
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-emerald-700">Service Coverage & Conditions</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <TextField label="Services included" value={form.servicesIncluded} onChange={(value) => update("servicesIncluded", value)} />
              <TextField label="Exclusions" value={form.exclusions} onChange={(value) => update("exclusions", value)} />
              <div className="md:col-span-2"><TextField label="Renewal terms" value={form.renewalTerms} onChange={(value) => update("renewalTerms", value)} rows={2} /></div>
            </div>
          </section>
        </>
      )}

      {templateType !== "product" && (
        <section className={`rounded-2xl border ${theme.border} bg-white p-5 shadow-sm`}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className={`text-sm font-bold uppercase tracking-wider ${theme.text}`}>{config.itemLabel} Pricing</h3>
            <button type="button" onClick={addItem} className={`inline-flex items-center gap-2 rounded-lg ${theme.button} px-3 py-2 text-sm font-semibold text-white`}><Plus className="h-4 w-4" /> Add Item</button>
          </div>
          <div className="space-y-3">
            {form.items.map((item, index) => (
              <div key={item.id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-2 xl:grid-cols-5">
                <Field label={`${config.itemLabel} *`} value={item.name} onChange={(value) => updateItem(index, "name", value)} />
                <Field label="Description" value={item.description} onChange={(value) => updateItem(index, "description", value)} />
                <Field label="Quantity" type="number" min="1" value={item.quantity} onChange={(value) => updateItem(index, "quantity", Number(value))} />
                <Field label="Unit price (₹)" type="number" min="0" value={item.unitPrice} onChange={(value) => updateItem(index, "unitPrice", Number(value))} />
                <Field label="Tax %" type="number" min="0" value={item.taxPercentage} onChange={(value) => updateItem(index, "taxPercentage", Number(value))} />
                <div className="flex items-center justify-between md:col-span-2 xl:col-span-5">
                  <span className="font-semibold">Line total: {currency(lineAmount(item))}</span>
                  <button type="button" onClick={() => removeItem(index)} className="rounded-lg border border-red-200 bg-white p-2 text-red-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Payment & Terms</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Payment terms" value={form.paymentTerms} onChange={(value) => update("paymentTerms", value)} />
            <Field label="Payment method" value={form.paymentMethod} onChange={(value) => update("paymentMethod", value)} />
            <div className="md:col-span-2"><TextField label="Terms and conditions" value={form.termsAndConditions} onChange={(value) => update("termsAndConditions", value)} /></div>
            <div className="md:col-span-2"><TextField label="Additional notes" value={form.notes} onChange={(value) => update("notes", value)} rows={2} /></div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Pricing Summary</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><strong>{currency(totals.subtotal + totals.discount)}</strong></div>
            <div className="flex justify-between"><span>Discount</span><strong>-{currency(totals.discount)}</strong></div>
            <div className="flex justify-between"><span>Tax / GST</span><strong>{currency(totals.tax)}</strong></div>
            {templateType === "product" && <div className="flex justify-between"><span>Delivery charges</span><strong>{currency(totals.extra)}</strong></div>}
            <div className={`mt-3 flex justify-between rounded-lg ${theme.bar} p-3 text-base font-bold text-white`}><span>Grand Total</span><span>{currency(totals.grandTotal)}</span></div>
          </div>
        </div>
      </section>

      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
        <p className="text-xs text-slate-500">Review the quotation details before saving.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={saving}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            <Eye className="h-4 w-4" /> Preview
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            aria-busy={saving}
            className="relative z-10 inline-flex min-w-[190px] shrink-0 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              backgroundColor:
                templateType === "product"
                  ? "#7c3aed"
                  : templateType === "maintenance"
                  ? "#059669"
                  : "#2563eb",
              color: "#ffffff",
              whiteSpace: "nowrap",
            }}
          >
            <Save className="h-4 w-4 shrink-0" style={{ color: "#ffffff" }} />
            <span style={{ color: "#ffffff", display: "inline" }}>
              {saving ? "Saving Quotation..." : "Save Quotation"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
