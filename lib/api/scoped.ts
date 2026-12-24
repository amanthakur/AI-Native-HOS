import { busyTimes, oneHospital } from "@/lib/permissions/scope";
import { useDb } from "@/store/db";
import { getSession } from "@/store/session";

/** One hospital's records, for services. Never read the whole store from a service: it holds every hospital. */
export const hospitalData = (hospitalId = getSession()?.hospitalId ?? "") => oneHospital(useDb.getState(), hospitalId);
export const allBookings = () => busyTimes(getSession(), useDb.getState());
